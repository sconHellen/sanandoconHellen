/**
 * Admin panel data and actions. Every action that changes something writes audit_log with
 * the acting admin. Pure functions over the Drizzle instance (shared with tests).
 */
import { and, count, desc, eq, gte, ilike, inArray, isNull, or, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { PLAN_DISPLAY, PLANS, PLANS_ON_SALE, monthlyEquivalent, type PlanKey } from "../../config/plans.ts";
import { recomputeEntitlements } from "../hotmart/repo.ts";
import * as schema from "../../db/schema.ts";
import type { Db } from "../../db/types.ts";
import { packagePart } from "../custom-meditation/service.ts";

const { accessTokens, auditLog, customMeditations, devices, emailSignups, entitlements, hotmartEvents, legalAcceptances, legalDocuments, orders, playbackLocks, playbackProgress, sessions, subscriptions, users } = schema;

export const PAGE_SIZE = 50;

/**
 * Courtesy access (tests, collaborations, gifts) is a subscription row that never touches
 * Hotmart: its code starts with this prefix, its status is "canceled" and it ends at
 * current_period_end, so it expires on its own through the normal entitlement rules.
 */
export const COURTESY_PREFIX = "cortesia:";
export const isCourtesy = (code: string | null | undefined) => Boolean(code?.startsWith(COURTESY_PREFIX));
const startOfMonth = (now: Date) => new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));

async function audit(db: Db, actor: string, action: string, subjectType: string, subjectId: string, metadata?: Record<string, unknown>) {
  await db.insert(auditLog).values({ actorUserId: actor, action, subjectType, subjectId, metadata: metadata ?? null });
}

// ------------------------------------------------------------ summary

export async function summary(db: Db, now: Date) {
  const month = startOfMonth(now);
  const all = await db.select({ planKey: subscriptions.planKey, status: subscriptions.status, createdAt: subscriptions.createdAt, updatedAt: subscriptions.updatedAt, periodEnd: subscriptions.currentPeriodEnd, code: subscriptions.hotmartSubscriberCode }).from(subscriptions);
  const courtesyActive = all.filter((s) => isCourtesy(s.code) && s.status === "canceled" && s.periodEnd !== null && s.periodEnd > now).length;
  const subs = all.filter((s) => !isCourtesy(s.code));

  const byPlan: Record<string, number> = Object.fromEntries(Object.keys(PLANS).map((k) => [k, 0]));
  let monthlyRevenue = 0;
  let newThisMonth = 0;
  let endedThisMonth = 0;
  for (const s of subs) {
    const withAccess = s.status === "active" || s.status === "past_due" || (s.status === "canceled" && s.periodEnd !== null && s.periodEnd > now);
    if (withAccess && s.planKey in byPlan) byPlan[s.planKey]!++;
    if ((s.status === "active" || s.status === "past_due") && s.planKey in PLANS) {
      const p = PLANS[s.planKey as PlanKey];
      monthlyRevenue += p.period === "monthly" ? p.priceUsd : monthlyEquivalent(p.priceUsd);
    }
    if (s.createdAt >= month) newThisMonth++;
    if ((s.status === "canceled" || s.status === "revoked" || s.status === "expired") && s.updatedAt >= month) endedThisMonth++;
  }

  const [gifts] = await db.select({ total: count(), month: sql<number>`count(*) filter (where ${emailSignups.createdAt} >= ${month.toISOString()}::timestamptz)`.mapWith(Number) }).from(emailSignups).where(eq(emailSignups.list, "gift"));
  const [failed] = await db.select({ n: count() }).from(hotmartEvents).where(eq(hotmartEvents.status, "failed"));
  const [reviews] = await db.select({ n: count() }).from(auditLog).where(and(eq(auditLog.action, "hotmart_review"), gte(auditLog.createdAt, new Date(now.getTime() - 30 * 86400_000))));
  const [pendingDevices] = await db.select({ n: count() }).from(devices).where(eq(devices.status, "pending_review"));
  const [ordersMonth] = await db.select({ n: count() }).from(orders).where(gte(orders.createdAt, month));

  return {
    byPlan,
    activeTotal: Object.values(byPlan).reduce((a, b) => a + b, 0),
    monthlyRevenue: Math.round(monthlyRevenue * 100) / 100,
    newThisMonth,
    endedThisMonth,
    gifts: { total: gifts?.total ?? 0, month: gifts?.month ?? 0 },
    failedEvents: failed?.n ?? 0,
    reviews30d: reviews?.n ?? 0,
    pendingDevices: pendingDevices?.n ?? 0,
    ordersThisMonth: ordersMonth?.n ?? 0,
    courtesyActive,
  };
}

// ------------------------------------------------------------ people

export async function listPeople(db: Db, q: string, page: number) {
  const term = q.trim().slice(0, 100);
  const where = and(isNull(users.deletedAt), term ? or(ilike(users.email, `%${term}%`), ilike(users.name, `%${term}%`)) : undefined);
  const rows = await db
    .select({
      id: users.id,
      email: users.email,
      name: users.name,
      isAdmin: users.isAdmin,
      createdAt: users.createdAt,
      plan: sql<string | null>`(select case when s.hotmart_subscriber_code like 'cortesia:%' then 'courtesy_' || s.plan_key else s.plan_key end from subscriptions s where s.user_id = "users"."id" order by s.updated_at desc limit 1)`,
      status: sql<string | null>`(select case when s.hotmart_subscriber_code like 'cortesia:%' then (case when s.status <> 'revoked' and s.current_period_end > now() then (case when exists (select 1 from devices d where d.user_id = s.user_id) then 'courtesy_active' else 'courtesy_pending' end) else 'courtesy_ended' end) else s.status::text end from subscriptions s where s.user_id = "users"."id" order by s.updated_at desc limit 1)`,
      lastSeen: sql<Date | null>`(select max(d.last_seen_at) from devices d where d.user_id = "users"."id")`.mapWith((v) => (v ? new Date(v) : null)),
    })
    .from(users)
    .where(where)
    .orderBy(desc(users.createdAt))
    .limit(PAGE_SIZE + 1)
    .offset(page * PAGE_SIZE);
  return { rows: rows.slice(0, PAGE_SIZE), hasMore: rows.length > PAGE_SIZE };
}

export async function personDetail(db: Db, userId: string, now: Date) {
  const [user] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
  if (!user) return null;
  const [subs, ords, devs, ents, legal, activity] = await Promise.all([
    db.select().from(subscriptions).where(eq(subscriptions.userId, userId)).orderBy(desc(subscriptions.updatedAt)),
    db.select().from(orders).where(eq(orders.userId, userId)).orderBy(desc(orders.createdAt)),
    db.select().from(devices).where(eq(devices.userId, userId)).orderBy(desc(devices.createdAt)),
    db.select().from(entitlements).where(eq(entitlements.userId, userId)),
    db.select({ kind: legalDocuments.kind, version: legalDocuments.version, acceptedAt: legalAcceptances.acceptedAt }).from(legalAcceptances).innerJoin(legalDocuments, eq(legalDocuments.id, legalAcceptances.documentId)).where(eq(legalAcceptances.userId, userId)),
    db.select().from(auditLog).where(or(eq(auditLog.actorUserId, userId), eq(auditLog.subjectId, userId))).orderBy(desc(auditLog.createdAt)).limit(30),
  ]);
  return { user, subscriptions: subs, orders: ords, devices: devs, entitlements: ents.filter((e) => !e.expiresAt || e.expiresAt > now), legal, activity };
}

// ------------------------------------------------------------ devices under review

export async function pendingDevices(db: Db) {
  return db
    .select({ id: devices.id, label: devices.label, createdAt: devices.createdAt, userId: devices.userId, email: users.email })
    .from(devices)
    .innerJoin(users, eq(users.id, devices.userId))
    .where(eq(devices.status, "pending_review"))
    .orderBy(desc(devices.createdAt));
}

/**
 * Approves a device left under review by the old one-device rule (none are created since
 * 2026-12-10): it becomes active; the person's other devices stay signed in.
 */
export async function approveDevice(db: Db, actor: string, deviceId: string, now: Date): Promise<{ userId: string } | null> {
  return db.transaction(async (tx) => {
    const [dev] = await tx.select().from(devices).where(and(eq(devices.id, deviceId), eq(devices.status, "pending_review"))).limit(1);
    if (!dev) return null;
    await tx.update(devices).set({ status: "active" }).where(eq(devices.id, deviceId));
    await tx.insert(auditLog).values({ actorUserId: actor, action: "admin_device_approved", subjectType: "device", subjectId: deviceId, metadata: { user: dev.userId } });
    return { userId: dev.userId };
  });
}

export async function rejectDevice(db: Db, actor: string, deviceId: string, now: Date): Promise<boolean> {
  const [dev] = await db.update(devices).set({ status: "revoked", revokedAt: now }).where(and(eq(devices.id, deviceId), eq(devices.status, "pending_review"))).returning({ userId: devices.userId });
  if (!dev) return false;
  await audit(db, actor, "admin_device_rejected", "device", deviceId, { user: dev.userId });
  return true;
}

// ------------------------------------------------------------ subscriptions, orders, events, gifts, activity

export const SUB_STATUSES = ["active", "past_due", "canceled", "revoked", "expired"] as const;

export async function listSubscriptions(db: Db, status: string | null, page: number) {
  const where = status && (SUB_STATUSES as readonly string[]).includes(status) ? eq(subscriptions.status, status as (typeof SUB_STATUSES)[number]) : undefined;
  const rows = await db
    .select({ id: subscriptions.id, userId: subscriptions.userId, email: users.email, planKey: subscriptions.planKey, status: subscriptions.status, periodEnd: subscriptions.currentPeriodEnd, graceUntil: subscriptions.graceUntil, code: subscriptions.hotmartSubscriberCode, createdAt: subscriptions.createdAt, updatedAt: subscriptions.updatedAt, signedIn: sql<boolean>`exists (select 1 from devices d where d.user_id = ${subscriptions.userId})` })
    .from(subscriptions)
    .innerJoin(users, eq(users.id, subscriptions.userId))
    .where(where)
    .orderBy(desc(subscriptions.updatedAt))
    .limit(PAGE_SIZE + 1)
    .offset(page * PAGE_SIZE);
  return { rows: rows.slice(0, PAGE_SIZE), hasMore: rows.length > PAGE_SIZE };
}

export async function listOrders(db: Db, page: number) {
  const rows = await db
    .select({ id: orders.id, userId: orders.userId, email: users.email, serviceKey: orders.serviceKey, status: orders.status, transaction: orders.hotmartTransaction, createdAt: orders.createdAt })
    .from(orders)
    .innerJoin(users, eq(users.id, orders.userId))
    .orderBy(desc(orders.createdAt))
    .limit(PAGE_SIZE + 1)
    .offset(page * PAGE_SIZE);
  return { rows: rows.slice(0, PAGE_SIZE), hasMore: rows.length > PAGE_SIZE };
}

export const EVENT_STATUSES = ["pending", "processed", "failed", "ignored"] as const;

export async function listEvents(db: Db, status: string | null, page: number) {
  const where = status && (EVENT_STATUSES as readonly string[]).includes(status) ? eq(hotmartEvents.status, status as (typeof EVENT_STATUSES)[number]) : undefined;
  const rows = await db
    .select({ id: hotmartEvents.id, eventId: hotmartEvents.hotmartEventId, type: hotmartEvents.eventType, env: hotmartEvents.environment, status: hotmartEvents.status, attempts: hotmartEvents.attempts, lastError: hotmartEvents.lastError, receivedAt: hotmartEvents.receivedAt, email: sql<string | null>`${hotmartEvents.payload} #>> '{data,buyer,email}'` })
    .from(hotmartEvents)
    .where(where)
    .orderBy(desc(hotmartEvents.receivedAt))
    .limit(PAGE_SIZE + 1)
    .offset(page * PAGE_SIZE);
  return { rows: rows.slice(0, PAGE_SIZE), hasMore: rows.length > PAGE_SIZE };
}

export async function listReviews(db: Db) {
  return db
    .select({ id: auditLog.id, eventRowId: auditLog.subjectId, metadata: auditLog.metadata, createdAt: auditLog.createdAt, type: hotmartEvents.eventType, email: sql<string | null>`${hotmartEvents.payload} #>> '{data,buyer,email}'` })
    .from(auditLog)
    .leftJoin(hotmartEvents, sql`${hotmartEvents.id}::text = ${auditLog.subjectId}`)
    .where(eq(auditLog.action, "hotmart_review"))
    .orderBy(desc(auditLog.createdAt))
    .limit(50);
}

export async function listGifts(db: Db, page: number, all = false) {
  const q = db.select({ email: emailSignups.email, name: emailSignups.name, createdAt: emailSignups.createdAt, consentAt: emailSignups.consentAt, privacyVersion: emailSignups.privacyVersion, unsubscribedAt: emailSignups.unsubscribedAt }).from(emailSignups).where(eq(emailSignups.list, "gift")).orderBy(desc(emailSignups.createdAt));
  if (all) return { rows: await q, hasMore: false };
  const rows = await q.limit(PAGE_SIZE + 1).offset(page * PAGE_SIZE);
  return { rows: rows.slice(0, PAGE_SIZE), hasMore: rows.length > PAGE_SIZE };
}

/** CSV with a formula-injection guard (cells starting with = + - @ are prefixed with '). */
export function toCsv(rows: Record<string, unknown>[]): string {
  if (!rows.length) return "";
  const cols = Object.keys(rows[0]!);
  const cell = (v: unknown) => {
    let s = v instanceof Date ? v.toISOString() : v === null || v === undefined ? "" : String(v);
    if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
    return /[",\n\r;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [cols.join(","), ...rows.map((r) => cols.map((c) => cell(r[c])).join(","))].join("\r\n") + "\r\n";
}

export async function listActivity(db: Db, page: number) {
  const rows = await db
    .select({ id: auditLog.id, action: auditLog.action, subjectType: auditLog.subjectType, subjectId: auditLog.subjectId, metadata: auditLog.metadata, createdAt: auditLog.createdAt, actor: users.email })
    .from(auditLog)
    .leftJoin(users, eq(users.id, auditLog.actorUserId))
    .orderBy(desc(auditLog.createdAt))
    .limit(PAGE_SIZE + 1)
    .offset(page * PAGE_SIZE);
  return { rows: rows.slice(0, PAGE_SIZE), hasMore: rows.length > PAGE_SIZE };
}

// ------------------------------------------------------------ GDPR

/** Everything we hold about a person (right of access / portability). */
export async function exportPerson(db: Db, actor: string, userId: string) {
  const [user] = await db.select({ id: users.id, email: users.email, name: users.name, createdAt: users.createdAt, deletedAt: users.deletedAt }).from(users).where(eq(users.id, userId)).limit(1);
  if (!user) return null;
  const [subs, ords, devs, ents, legal, progress, signups] = await Promise.all([
    db.select({ plan: subscriptions.planKey, status: subscriptions.status, periodEnd: subscriptions.currentPeriodEnd, createdAt: subscriptions.createdAt }).from(subscriptions).where(eq(subscriptions.userId, userId)),
    db.select({ service: orders.serviceKey, status: orders.status, createdAt: orders.createdAt }).from(orders).where(eq(orders.userId, userId)),
    db.select({ label: devices.label, status: devices.status, createdAt: devices.createdAt, lastSeenAt: devices.lastSeenAt }).from(devices).where(eq(devices.userId, userId)),
    db.select({ key: entitlements.key, expiresAt: entitlements.expiresAt }).from(entitlements).where(eq(entitlements.userId, userId)),
    db.select({ kind: legalDocuments.kind, version: legalDocuments.version, acceptedAt: legalAcceptances.acceptedAt }).from(legalAcceptances).innerJoin(legalDocuments, eq(legalDocuments.id, legalAcceptances.documentId)).where(eq(legalAcceptances.userId, userId)),
    db.select({ meditationId: playbackProgress.meditationId, positionSeconds: playbackProgress.positionSeconds, completedAt: playbackProgress.completedAt }).from(playbackProgress).where(eq(playbackProgress.userId, userId)),
    db.select({ list: emailSignups.list, consentAt: emailSignups.consentAt, privacyVersion: emailSignups.privacyVersion }).from(emailSignups).where(sql`lower(${emailSignups.email}) = lower(${user.email})`),
  ]);
  const custom = await db
    .select({ callName: customMeditations.callName, intention: customMeditations.intention, answers: customMeditations.answers, briefAt: customMeditations.briefAt, deliveredAt: customMeditations.deliveredAt })
    .from(customMeditations)
    .where(eq(customMeditations.userId, userId));
  await audit(db, actor, "admin_gdpr_export", "user", userId);
  return { exportedAt: new Date().toISOString(), user, subscriptions: subs, orders: ords, devices: devs, entitlements: ents, legalAcceptances: legal, playbackProgress: progress, emailSignups: signups, customMeditations: custom };
}

/**
 * Right to erasure: removes personal data and access. Billing rows (subscriptions, orders,
 * Hotmart notices) stay without personal data, as accounting records; Hotmart keeps its own
 * copy. Cancel the subscription in Hotmart first, or a later charge creates the account again.
 */
export async function erasePerson(db: Db, actor: string, userId: string, now: Date): Promise<boolean> {
  return db.transaction(async (tx) => {
    const [user] = await tx.select({ email: users.email, deletedAt: users.deletedAt, isAdmin: users.isAdmin }).from(users).where(eq(users.id, userId)).limit(1);
    if (!user || user.deletedAt || user.isAdmin) return false;
    await tx.delete(emailSignups).where(sql`lower(${emailSignups.email}) = lower(${user.email})`);
    await tx.delete(sessions).where(eq(sessions.userId, userId));
    await tx.delete(playbackLocks).where(eq(playbackLocks.userId, userId));
    await tx.delete(devices).where(eq(devices.userId, userId));
    await tx.delete(accessTokens).where(eq(accessTokens.userId, userId));
    await tx.delete(schema.emailChanges).where(eq(schema.emailChanges.userId, userId));
    await tx.delete(entitlements).where(eq(entitlements.userId, userId));
    await tx.delete(playbackProgress).where(eq(playbackProgress.userId, userId));
    await tx.delete(legalAcceptances).where(eq(legalAcceptances.userId, userId));
    // Personalised meditations: the text and the audio carry personal data (the audio files are
    // deleted from storage by the calling action, with the keys from customMediaKeys()).
    await tx.update(customMeditations).set({ callName: "", intention: "", answers: null, moderation: null, mediaKey: null, player: null, updatedAt: now }).where(eq(customMeditations.userId, userId));
    await tx.update(schema.customChangeRequests).set({ message: "", moderation: null }).where(eq(schema.customChangeRequests.userId, userId));
    await tx.update(subscriptions).set({ status: "revoked", updatedAt: now }).where(and(eq(subscriptions.userId, userId), inArray(subscriptions.status, ["active", "past_due", "canceled"])));
    // Stored Hotmart notices: drop the buyer's email and name, keep the billing facts.
    await tx
      .update(hotmartEvents)
      .set({ payload: sql`${hotmartEvents.payload} #- '{data,buyer}' #- '{data,subscriber,email}' #- '{data,subscriber,name}' #- '{data,subscription,user}'` })
      .where(sql`position(${'"' + user.email.toLowerCase() + '"'} in lower(${hotmartEvents.payload}::text)) > 0`);
    // Keep the row (foreign keys of billing records) but without personal data.
    await tx.update(users).set({ email: `borrado-${userId}@invalid.invalid`, name: null, deletedAt: now }).where(eq(users.id, userId));
    await tx.insert(auditLog).values({ actorUserId: actor, action: "admin_gdpr_erase", subjectType: "user", subjectId: userId });
    return true;
  });
}


// ------------------------------------------------------------ courtesy access

/** Plans Hellen can give as a courtesy: the ones on sale (Bienestar monthly/yearly, Premium yearly). */
export const COURTESY_PLANS: readonly PlanKey[] = PLANS_ON_SALE;

/** "Bienestar mensual", "Bienestar anual", "Premium anual". */
export function planLabel(key: PlanKey): string {
  const p = PLANS[key];
  return `${PLAN_DISPLAY[p.tier].name} ${p.period === "yearly" ? "anual" : "mensual"}`;
}

export async function grantCourtesy(
  db: Db,
  actor: string,
  input: { email: string; name?: string | null; planKey: PlanKey; days: number },
  now: Date,
): Promise<{ userId: string; activated: boolean }> {
  const email = input.email.trim().toLowerCase();
  const days = Math.max(1, Math.min(366, Math.round(input.days)));
  if (!COURTESY_PLANS.includes(input.planKey)) throw new Error("plan not offered as courtesy");
  const planKey = input.planKey;
  // Same tier and period as the plan sold, so Premium yearly counts its personalised meditations
  // per year (3) like a paid one.
  const { tier, period } = PLANS[planKey];
  return db.transaction(async (tx) => {
    const found = await tx.select({ id: users.id, deletedAt: users.deletedAt }).from(users).where(sql`lower(${users.email}) = ${email}`).limit(1);
    if (found[0]?.deletedAt) throw new Error("account erased");
    const userId = found[0]?.id ?? (await tx.insert(users).values({ email, name: input.name?.trim() || null }).returning({ id: users.id }))[0]!.id;
    const before = (await tx.select({ n: count() }).from(entitlements).where(eq(entitlements.userId, userId)))[0]?.n ?? 0;
    const end = new Date(now.getTime() + days * 86400_000);
    const [sub] = await tx
      .insert(subscriptions)
      .values({ userId, planKey, tier, period, status: "canceled", hotmartSubscriberCode: `${COURTESY_PREFIX}${crypto.randomUUID()}`, currentPeriodEnd: end, createdAt: now, updatedAt: now })
      .returning({ id: subscriptions.id });
    await recomputeEntitlements(tx, userId, now);
    await tx.insert(auditLog).values({ actorUserId: actor, action: "admin_courtesy_granted", subjectType: "user", subjectId: userId, metadata: { tier, plan: planKey, days, until: end.toISOString(), subscription: sub!.id } });
    return { userId, activated: before === 0 };
  });
}

export async function revokeCourtesy(db: Db, actor: string, subscriptionId: string, now: Date): Promise<string | null> {
  return db.transaction(async (tx) => {
    const [sub] = await tx.update(subscriptions).set({ status: "revoked", updatedAt: now }).where(and(eq(subscriptions.id, subscriptionId), sql`${subscriptions.hotmartSubscriberCode} like ${COURTESY_PREFIX + "%"}`)).returning({ userId: subscriptions.userId });
    if (!sub) return null;
    await recomputeEntitlements(tx, sub.userId, now);
    await tx.insert(auditLog).values({ actorUserId: actor, action: "admin_courtesy_revoked", subjectType: "user", subjectId: sub.userId, metadata: { subscription: subscriptionId } });
    return sub.userId;
  });
}

/** Stored audio files of a person's personalised meditations (deleted on erasure). */
export async function customMediaKeys(db: Db, userId: string): Promise<string[]> {
  const rows = await db.select({ key: customMeditations.mediaKey, player: customMeditations.player }).from(customMeditations).where(eq(customMeditations.userId, userId));
  return rows.flatMap((r) => storedFilesOf(r.key, r.player));
}

/** Every stored file of a delivery: the audio, or the package's voice, music and scene. */
export function storedFilesOf(key: string | null, player: unknown): string[] {
  if (!key) return [];
  return player ? [key, packagePart(key, "music"), packagePart(key, "scene")] : [key];
}


// ------------------------------------------------------------ account actions (Personas)

/** Optional reason typed by the admin, kept in the history. */
const cleanNote = (note: string | null | undefined) => (note ?? "").trim().slice(0, 500) || null;

/**
 * Deactivates (or activates again) an account: while deactivated the person cannot sign in,
 * receives no access links and their open sessions are closed. Plans and payments are untouched.
 */
export async function setAccountSuspended(db: Db, actor: string, userId: string, suspend: boolean, note: string | null, now: Date): Promise<boolean> {
  return db.transaction(async (tx) => {
    const [user] = await tx.select({ deletedAt: users.deletedAt, isAdmin: users.isAdmin, suspendedAt: users.suspendedAt }).from(users).where(eq(users.id, userId)).limit(1);
    if (!user || user.deletedAt || user.isAdmin) return false;
    if (Boolean(user.suspendedAt) === suspend) return true;
    await tx.update(users).set({ suspendedAt: suspend ? now : null }).where(eq(users.id, userId));
    if (suspend) {
      await tx.update(sessions).set({ revokedAt: now }).where(and(eq(sessions.userId, userId), isNull(sessions.revokedAt)));
      await tx.delete(playbackLocks).where(eq(playbackLocks.userId, userId));
    }
    await tx.insert(auditLog).values({ actorUserId: actor, action: suspend ? "admin_account_suspended" : "admin_account_activated", subjectType: "user", subjectId: userId, metadata: { note: cleanNote(note) } });
    return true;
  });
}

/**
 * Ends a plan now, from the panel: access to what it unlocked stops at once. It does NOT stop
 * the charges, which live in Hotmart (cancel there too). A plan ended here is never revived by
 * the daily reconciliation (same rule as refunds).
 */
export async function endSubscriptionNow(db: Db, actor: string, subscriptionId: string, note: string | null, now: Date): Promise<string | null> {
  return db.transaction(async (tx) => {
    const [sub] = await tx
      .update(subscriptions)
      .set({ status: "revoked", updatedAt: now })
      .where(and(eq(subscriptions.id, subscriptionId), inArray(subscriptions.status, ["active", "past_due", "canceled"])))
      .returning({ userId: subscriptions.userId, planKey: subscriptions.planKey, code: subscriptions.hotmartSubscriberCode });
    if (!sub) return null;
    await recomputeEntitlements(tx, sub.userId, now);
    await tx.insert(auditLog).values({ actorUserId: actor, action: "admin_plan_ended", subjectType: "user", subjectId: sub.userId, metadata: { note: cleanNote(note), subscription: subscriptionId, plan: sub.planKey, hotmart: sub.code } });
    return sub.userId;
  });
}

/** What the admins did ("Histórico"), newest first; optionally about one person. */
export async function listAdminHistory(db: Db, page: number, userId?: string) {
  const subject = alias(users, "subject");
  const rows = await db
    .select({
      id: auditLog.id,
      action: auditLog.action,
      metadata: auditLog.metadata,
      createdAt: auditLog.createdAt,
      subjectId: auditLog.subjectId,
      actorName: users.name,
      actorEmail: users.email,
      subjectName: subject.name,
      subjectEmail: subject.email,
    })
    .from(auditLog)
    .leftJoin(users, eq(users.id, auditLog.actorUserId))
    .leftJoin(subject, and(eq(auditLog.subjectType, "user"), sql`${subject.id}::text = ${auditLog.subjectId}`))
    .where(and(ilike(auditLog.action, "admin\\_%"), sql`${auditLog.action} not in ('admin_login', 'admin_login_refused')`, userId ? eq(auditLog.subjectId, userId) : undefined))
    .orderBy(desc(auditLog.createdAt))
    .limit(PAGE_SIZE + 1)
    .offset(page * PAGE_SIZE);
  return { rows: rows.slice(0, PAGE_SIZE), hasMore: rows.length > PAGE_SIZE };
}

/** The admin's own display name in the panel. */
export async function setOwnName(db: Db, userId: string, name: string): Promise<void> {
  await db.update(users).set({ name: name.trim().slice(0, 80) || null }).where(eq(users.id, userId));
}
