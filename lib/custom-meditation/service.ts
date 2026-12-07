/**
 * Personalised meditation (brief §7.1, decision of 2026-12-07): the buyer tells Hellen what to
 * work on, Hellen uploads the audio from the admin panel and it appears in "Mi espacio".
 * One row in custom_meditations per approved order, created when the brief is sent.
 */
import { and, asc, desc, eq, isNull, sql } from "drizzle-orm";
import * as schema from "../../db/schema.ts";
import type { Db } from "../../db/types.ts";
import type { ModerationResult } from "../moderation/index.ts";
import { dueDate } from "./validate.ts";

const { auditLog, customMeditations, orders, users } = schema;
const SERVICE = "custom_meditation";

export interface MemberCustomOrder {
  orderId: string;
  boughtAt: Date;
  brief: { id: string; callName: string; intention: string; briefAt: Date; dueAt: Date; deliveredAt: Date | null; crisis: boolean } | null;
}

/** Approved personalised-meditation orders of a member, newest first. */
export async function memberCustomOrders(db: Db, userId: string): Promise<MemberCustomOrder[]> {
  const rows = await db
    .select({ order: orders, brief: customMeditations })
    .from(orders)
    .leftJoin(customMeditations, eq(customMeditations.orderId, orders.id))
    .where(and(eq(orders.userId, userId), eq(orders.serviceKey, SERVICE), eq(orders.status, "approved")))
    .orderBy(desc(orders.createdAt));
  return rows.map(({ order, brief }) => ({
    orderId: order.id,
    boughtAt: order.createdAt,
    brief: brief
      ? { id: brief.id, callName: brief.callName, intention: brief.intention, briefAt: brief.briefAt, dueAt: brief.dueAt, deliveredAt: brief.deliveredAt, crisis: brief.crisis }
      : null,
  }));
}

/** A buyer of a personalised meditation can sign in even without a plan (to send it and listen). */
export async function hasCustomOrder(db: Db, userId: string): Promise<boolean> {
  const rows = await db
    .select({ id: orders.id })
    .from(orders)
    .where(and(eq(orders.userId, userId), eq(orders.serviceKey, SERVICE), eq(orders.status, "approved")))
    .limit(1);
  return rows.length > 0;
}

export type SubmitResult = { ok: true; id: string; crisis: boolean } | { ok: false; reason: "not_found" | "already_sent" };

/** Saves what the buyer wants to work on. Only for their own approved order, only once. */
export async function submitBrief(
  db: Db,
  input: { userId: string; orderId: string; callName: string; intention: string; moderation: ModerationResult },
  now: Date,
): Promise<SubmitResult> {
  return db.transaction(async (tx) => {
    const order = await tx
      .select({ id: orders.id })
      .from(orders)
      .where(and(eq(orders.id, input.orderId), eq(orders.userId, input.userId), eq(orders.serviceKey, SERVICE), eq(orders.status, "approved")))
      .limit(1);
    if (!order[0]) return { ok: false, reason: "not_found" } as const;
    const crisis = input.moderation.verdict === "flag_crisis";
    const inserted = await tx
      .insert(customMeditations)
      .values({
        orderId: input.orderId,
        userId: input.userId,
        callName: input.callName,
        intention: input.intention,
        crisis,
        moderation: input.moderation,
        briefAt: now,
        dueAt: dueDate(now),
      })
      .onConflictDoNothing({ target: customMeditations.orderId })
      .returning({ id: customMeditations.id });
    if (!inserted[0]) return { ok: false, reason: "already_sent" } as const;
    await tx.insert(auditLog).values({
      actorUserId: input.userId,
      action: "custom_brief_sent",
      subjectType: "custom_meditation",
      subjectId: inserted[0].id,
      metadata: { crisis, moderation: input.moderation.reasons },
    });
    return { ok: true, id: inserted[0].id, crisis } as const;
  });
}

export interface AdminCustomRow {
  orderId: string;
  orderStatus: string;
  boughtAt: Date;
  email: string;
  name: string | null;
  userId: string;
  brief: (typeof customMeditations.$inferSelect) | null;
}

/**
 * Hellen's list: crisis first, then the ones to make (closest deadline first), then the ones
 * waiting for the buyer's brief, then the delivered ones.
 */
export async function adminCustomList(db: Db): Promise<AdminCustomRow[]> {
  const rows = await db
    .select({ order: orders, brief: customMeditations, email: users.email, name: users.name })
    .from(orders)
    .innerJoin(users, eq(users.id, orders.userId))
    .leftJoin(customMeditations, eq(customMeditations.orderId, orders.id))
    .where(eq(orders.serviceKey, SERVICE))
    .orderBy(
      sql`case when ${customMeditations.crisis} and ${customMeditations.deliveredAt} is null then 0
               when ${customMeditations.id} is not null and ${customMeditations.deliveredAt} is null then 1
               when ${customMeditations.id} is null then 2 else 3 end`,
      asc(customMeditations.dueAt),
      desc(orders.createdAt),
    )
    .limit(200);
  return rows.map((r) => ({ orderId: r.order.id, orderStatus: r.order.status, boughtAt: r.order.createdAt, email: r.email, name: r.name, userId: r.order.userId, brief: r.brief }));
}

export async function customById(db: Db, id: string) {
  const rows = await db
    .select({ brief: customMeditations, email: users.email, name: users.name, orderStatus: orders.status })
    .from(customMeditations)
    .innerJoin(users, eq(users.id, customMeditations.userId))
    .innerJoin(orders, eq(orders.id, customMeditations.orderId))
    .where(eq(customMeditations.id, id))
    .limit(1);
  return rows[0] ?? null;
}

/** Storage key for a new upload (a fresh name each time, so a replaced file is never cached). */
export function uploadKey(id: string, ext: string, nonce: string): string {
  return `personalizadas/${id}/${nonce}.${ext}`;
}

/** Marks the meditation as delivered with the uploaded file. Returns false if it does not exist. */
export async function deliver(db: Db, id: string, mediaKey: string, adminUserId: string, now: Date): Promise<boolean> {
  if (!mediaKey.startsWith(`personalizadas/${id}/`)) return false;
  return db.transaction(async (tx) => {
    const updated = await tx
      .update(customMeditations)
      .set({ mediaKey, deliveredAt: now, updatedAt: now })
      .where(eq(customMeditations.id, id))
      .returning({ id: customMeditations.id });
    if (!updated[0]) return false;
    await tx.insert(auditLog).values({ actorUserId: adminUserId, action: "admin_custom_delivered", subjectType: "custom_meditation", subjectId: id, metadata: { mediaKey } });
    return true;
  });
}

/** Storage key of a delivered meditation, only for its owner while the order stays approved. */
export async function deliveredKeyFor(db: Db, userId: string, id: string): Promise<string | null> {
  const rows = await db
    .select({ key: customMeditations.mediaKey })
    .from(customMeditations)
    .innerJoin(orders, eq(orders.id, customMeditations.orderId))
    .where(and(eq(customMeditations.id, id), eq(customMeditations.userId, userId), eq(orders.status, "approved")))
    .limit(1);
  return rows[0]?.key ?? null;
}

/** Pending briefs without delivery, for the admin summary. */
export async function pendingCustomCount(db: Db): Promise<number> {
  const rows = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(customMeditations)
    .innerJoin(orders, eq(orders.id, customMeditations.orderId))
    .where(and(isNull(customMeditations.deliveredAt), eq(orders.status, "approved")));
  return rows[0]?.n ?? 0;
}
