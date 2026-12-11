/**
 * Database side of the Hotmart integration: store events idempotently and apply the
 * effects planned by effects.ts inside ONE transaction (all or nothing).
 * Takes the Drizzle instance as a parameter so it can run in routes, the cron job and tests.
 */
import { and, eq, inArray, isNull, lte, or, sql } from "drizzle-orm";
import * as schema from "../../db/schema.ts";
import type { Db, Tx } from "../../db/types.ts";
import { PLANS, type HotmartEnvironment } from "../../config/plans.ts";
import { deriveEntitlements, planEffects, type Effect, type SubscriptionStatus } from "./effects.ts";
import { minimizePayload, parseHotmartEvent, type HotmartEvent } from "./events.ts";
import { previousOwnerOf } from "../account/email-change.ts";

export type { Db };
const { auditLog, checkoutConsents, entitlements, hotmartEvents, orders, sessions, subscriptions, users } = schema;

/** Stores the (minimised) event once. Returns null when the id was already received. */
export async function storeEvent(db: Db, e: HotmartEvent, env: HotmartEnvironment): Promise<string | null> {
  const rows = await db
    .insert(hotmartEvents)
    .values({ hotmartEventId: e.id, eventType: e.event, environment: env, payload: minimizePayload(e), status: "pending" })
    .onConflictDoNothing({ target: hotmartEvents.hotmartEventId })
    .returning({ id: hotmartEvents.id });
  return rows[0]?.id ?? null;
}

async function upsertUser(tx: Tx, email: string, name?: string): Promise<string> {
  const normalized = email.trim().toLowerCase();
  const existing = await tx.select({ id: users.id }).from(users).where(sql`lower(${users.email}) = ${normalized}`).limit(1);
  if (existing[0]) {
    if (name) await tx.update(users).set({ name }).where(and(eq(users.id, existing[0].id), isNull(users.name)));
    return existing[0].id;
  }
  // The person changed their email here: Hotmart still sends the purchase email (renewals).
  const moved = await previousOwnerOf(tx, normalized);
  if (moved) return moved;
  const inserted = await tx.insert(users).values({ email: normalized, name: name ?? null }).returning({ id: users.id });
  return inserted[0]!.id;
}

/** Replaces the user's entitlements with the ones derived from ALL their subscriptions. */
export async function recomputeEntitlements(tx: Tx, userId: string, now: Date): Promise<void> {
  const subs = await tx
    .select({ planKey: subscriptions.planKey, status: subscriptions.status, periodEnd: subscriptions.currentPeriodEnd, graceUntil: subscriptions.graceUntil })
    .from(subscriptions)
    .where(eq(subscriptions.userId, userId));
  const derived = deriveEntitlements(
    subs.filter((s): s is typeof s & { planKey: keyof typeof PLANS } => s.planKey in PLANS),
    now,
  );
  await tx.delete(entitlements).where(eq(entitlements.userId, userId));
  if (derived.size) {
    await tx.insert(entitlements).values([...derived].map(([key, expiresAt]) => ({ userId, key, expiresAt })));
  }
}

export interface ApplyResult {
  /** Human-readable notes (e.g. "unknown subscriber"), stored on the event row. */
  notes: string[];
  /** Users who had no access before and have some now (they get a welcome link after commit). */
  activated: string[];
  /** Personalised-meditation orders that just became approved (the buyer gets an email). */
  ordersApproved: string[];
}

/** Called AFTER the transaction commits with the users whose access just started. */
export type ActivationHook = (userIds: string[], approvedOrderIds?: string[]) => Promise<void>;

async function hasAccess(tx: Tx, userId: string, now: Date): Promise<boolean> {
  const rows = await tx.select({ expiresAt: entitlements.expiresAt }).from(entitlements).where(eq(entitlements.userId, userId));
  return rows.some((r) => r.expiresAt === null || r.expiresAt > now);
}

export async function applyEffects(tx: Tx, effects: Effect[], now: Date, eventRowId: string): Promise<ApplyResult> {
  const notes: string[] = [];
  const touchedUsers = new Set<string>();
  const ordersApproved: string[] = [];

  for (const fx of effects) {
    switch (fx.type) {
      case "subscription.upsert": {
        const userId = await upsertUser(tx, fx.email, fx.name);
        const plan = PLANS[fx.planKey];
        await tx
          .insert(subscriptions)
          .values({
            userId,
            planKey: fx.planKey,
            tier: plan.tier,
            period: plan.period,
            status: fx.status,
            hotmartSubscriberCode: fx.subscriberCode,
            hotmartTransaction: fx.transaction ?? null,
            currentPeriodEnd: fx.periodEnd,
            graceUntil: fx.graceUntil,
          })
          .onConflictDoUpdate({
            target: subscriptions.hotmartSubscriberCode,
            set: {
              userId,
              planKey: fx.planKey,
              tier: plan.tier,
              period: plan.period,
              status: fx.status,
              currentPeriodEnd: fx.periodEnd ?? sql`${subscriptions.currentPeriodEnd}`,
              graceUntil: fx.graceUntil,
              ...(fx.transaction ? { hotmartTransaction: fx.transaction } : {}),
              updatedAt: now,
            },
          });
        touchedUsers.add(userId);
        break;
      }
      case "subscription.update": {
        const current = await tx.select().from(subscriptions).where(eq(subscriptions.hotmartSubscriberCode, fx.subscriberCode)).limit(1);
        const sub = current[0];
        if (!sub) {
          notes.push(`unknown subscriber ${fx.subscriberCode} (the daily reconciliation will pick it up)`);
          break;
        }
        if (fx.onlyIfStatus && !fx.onlyIfStatus.includes(sub.status as SubscriptionStatus)) {
          notes.push(`no change: status is ${sub.status}`);
          break;
        }
        const set: Partial<typeof subscriptions.$inferInsert> = { updatedAt: now };
        if (fx.status) set.status = fx.status;
        if (fx.planKey) {
          set.planKey = fx.planKey;
          set.tier = PLANS[fx.planKey].tier;
          set.period = PLANS[fx.planKey].period;
        }
        if (fx.periodEnd !== undefined && fx.periodEnd !== null) set.currentPeriodEnd = fx.periodEnd;
        if (fx.graceUntil !== undefined) set.graceUntil = fx.graceUntil;
        await tx.update(subscriptions).set(set).where(eq(subscriptions.id, sub.id));
        touchedUsers.add(sub.userId);
        break;
      }
      case "order.upsert": {
        const userId = await upsertUser(tx, fx.email, fx.name);
        const before = await tx.select({ status: orders.status }).from(orders).where(eq(orders.hotmartTransaction, fx.transaction)).limit(1);
        const [saved] = await tx
          .insert(orders)
          .values({ userId, serviceKey: fx.serviceKey, status: fx.status, hotmartTransaction: fx.transaction })
          .onConflictDoUpdate({ target: orders.hotmartTransaction, set: { status: fx.status, updatedAt: now } })
          .returning({ id: orders.id });
        // PURCHASE_APPROVED and PURCHASE_COMPLETE both arrive: email only on the first approval.
        if ((fx.serviceKey === "custom_meditation" || fx.serviceKey === "custom_pack") && fx.status === "approved" && before[0]?.status !== "approved") ordersApproved.push(saved!.id);
        break;
      }
      case "sessions.revoke": {
        const sub = await tx.select({ userId: subscriptions.userId }).from(subscriptions).where(eq(subscriptions.hotmartSubscriberCode, fx.subscriberCode)).limit(1);
        if (sub[0]) {
          await tx.update(sessions).set({ revokedAt: now }).where(and(eq(sessions.userId, sub[0].userId), isNull(sessions.revokedAt)));
        }
        break;
      }
      case "consent.link": {
        // Only an unlinked consent is claimed, so a reused sck cannot move someone else's record.
        const userId = await upsertUser(tx, fx.email);
        const linked = await tx
          .update(checkoutConsents)
          .set({ userId, hotmartTransaction: fx.transaction ?? null, linkedAt: now })
          .where(and(eq(checkoutConsents.id, fx.consentId), isNull(checkoutConsents.userId)))
          .returning({ id: checkoutConsents.id });
        if (!linked[0]) notes.push(`consent ${fx.consentId} not found or already linked`);
        break;
      }
      case "review": {
        await tx.insert(auditLog).values({ action: "hotmart_review", subjectType: "hotmart_event", subjectId: eventRowId, metadata: { reason: fx.reason } });
        notes.push(`review: ${fx.reason}`);
        break;
      }
    }
  }

  const activated: string[] = [];
  for (const userId of touchedUsers) {
    const before = await hasAccess(tx, userId, now);
    await recomputeEntitlements(tx, userId, now);
    if (!before && (await hasAccess(tx, userId, now))) activated.push(userId);
  }
  return { notes, activated, ordersApproved };
}

/**
 * Processes one stored event: plan → apply (transaction) → mark processed/ignored.
 * On error the event is marked failed with the error and retried later by the cron job.
 */
export async function processStoredEvent(
  db: Db,
  rowId: string,
  env: HotmartEnvironment,
  now = new Date(),
  onActivated?: ActivationHook,
): Promise<"processed" | "ignored" | "failed"> {
  const rows = await db.select().from(hotmartEvents).where(eq(hotmartEvents.id, rowId)).limit(1);
  const row = rows[0];
  if (!row || row.status === "processed" || row.status === "ignored") return (row?.status as "processed" | "ignored") ?? "ignored";

  try {
    const parsed = parseHotmartEvent(row.payload);
    if (!parsed.ok) throw new Error(`stored payload invalid: ${parsed.error}`);
    const plan = planEffects(parsed.event, env, now);
    let notes: string[] = [];
    let activated: string[] = [];
    let ordersApproved: string[] = [];
    await db.transaction(async (tx) => {
      ({ notes, activated, ordersApproved } = await applyEffects(tx, plan.effects, now, row.id));
      await tx.insert(auditLog).values({
        action: "hotmart_event",
        subjectType: "hotmart_event",
        subjectId: row.id,
        metadata: { event: row.eventType, ignored: plan.ignored ?? null, notes },
      });
      await tx
        .update(hotmartEvents)
        .set({
          status: plan.ignored ? "ignored" : "processed",
          processedAt: now,
          attempts: sql`${hotmartEvents.attempts} + 1`,
          lastError: plan.ignored ?? (notes.length ? notes.join("; ") : null),
        })
        .where(eq(hotmartEvents.id, row.id));
    });
    if ((activated.length || ordersApproved.length) && onActivated) {
      // Outside the transaction: an email failure must never undo a processed payment.
      await onActivated(activated, ordersApproved).catch((e) => console.error(`[access] welcome emails failed: ${e instanceof Error ? e.message : e}`));
    }
    return plan.ignored ? "ignored" : "processed";
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    await db
      .update(hotmartEvents)
      .set({ status: "failed", attempts: sql`${hotmartEvents.attempts} + 1`, lastError: message.slice(0, 1000) })
      .where(eq(hotmartEvents.id, row.id));
    console.error(`[hotmart] event ${row.hotmartEventId} failed: ${message}`);
    return "failed";
  }
}

/** Retries events left pending or failed (up to `maxAttempts` tries each). */
export async function reprocessPending(db: Db, env: HotmartEnvironment, maxAttempts = 10, now = new Date(), onActivated?: ActivationHook) {
  const rows = await db
    .select({ id: hotmartEvents.id })
    .from(hotmartEvents)
    .where(and(or(eq(hotmartEvents.status, "pending"), eq(hotmartEvents.status, "failed")), lte(hotmartEvents.attempts, maxAttempts - 1)))
    .orderBy(hotmartEvents.receivedAt)
    .limit(500);
  const results = { processed: 0, ignored: 0, failed: 0 };
  for (const r of rows) results[await processStoredEvent(db, r.id, env, now, onActivated)]++;
  return results;
}

/** Subscriptions by Hotmart subscriber code (used by the reconciliation). */
export async function subscriptionsByCode(db: Db, codes: string[]) {
  if (!codes.length) return [];
  return db.select().from(subscriptions).where(inArray(subscriptions.hotmartSubscriberCode, codes));
}
