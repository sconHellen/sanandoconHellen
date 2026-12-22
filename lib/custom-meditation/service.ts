/**
 * Personalised meditation (brief §7.1, decision of 2026-12-07): the buyer tells Hellen what to
 * work on, Hellen uploads the audio from the admin panel and it appears in "Mi espacio".
 * One row in custom_meditations per meditation of an approved shop order (one, or three for a
 * pack), or per monthly cycle of a Premium
 * subscription (see allowance.ts), created when the brief is sent.
 */
import { and, desc, eq, inArray, isNotNull, isNull, lt, ne, or, sql } from "drizzle-orm";
import * as schema from "../../db/schema.ts";
import type { Db } from "../../db/types.ts";
import type { ModerationResult } from "../moderation/index.ts";
import type { Answers } from "./form.ts";
import type { PackagePlayer } from "./package.ts";
import { currentPlan } from "../members/plan.ts";
import { CUSTOM_MEDITATION } from "../../config/custom-meditation.ts";
import { addMonths, premiumAllowance, type PremiumAllowance } from "./allowance.ts";
import { customBalance, type Balance } from "./balance.ts";
import { dueDate, isVideoKey } from "./validate.ts";
import { eraseOldChanges } from "./changes.ts";
import { isCourtesy, type CustomAccess } from "../admin/format.ts";

const { auditLog, customMeditations, orders, subscriptions, users } = schema;
/** Shop services that give personalised meditations: one alone, or a pack (config/custom-meditation.ts). */
const SERVICES = ["custom_meditation", "custom_pack"] as const;
const isCustomService = inArray(orders.serviceKey, [...SERVICES]);

/** How many meditations an order gives, and until when they can be asked for (null: no limit). */
export function orderAllowance(serviceKey: string, boughtAt: Date): { size: number; expiresAt: Date | null } {
  if (serviceKey !== "custom_pack") return { size: 1, expiresAt: null };
  return { size: CUSTOM_MEDITATION.packSize, expiresAt: addMonths(boughtAt, CUSTOM_MEDITATION.packValidMonths) };
}

export interface MemberCustomOrder {
  /** Stable key for the list (one per meditation, plus one per order with meditations left). */
  key: string;
  orderId: string;
  boughtAt: Date;
  /** Pack only: what is left and until when. */
  pack: { size: number; left: number; expiresAt: Date } | null;
  /** null: a meditation of this order still to ask for (the form's slot is the order id). */
  brief: { id: string; callName: string; intention: string; answers: Answers | null; briefAt: Date; dueAt: Date; deliveredAt: Date | null; crisis: boolean; scene: boolean; video: boolean } | null;
}

/**
 * Approved personalised-meditation orders of a member, newest first: every meditation already
 * asked for, and an open entry while the order has some left (a pack, until it expires).
 */
export async function memberCustomOrders(db: Db, userId: string, now: Date = new Date()): Promise<MemberCustomOrder[]> {
  const rows = await db
    .select({ order: orders, brief: customMeditations })
    .from(orders)
    .leftJoin(customMeditations, eq(customMeditations.orderId, orders.id))
    .where(and(eq(orders.userId, userId), isCustomService, eq(orders.status, "approved")))
    .orderBy(desc(orders.createdAt), desc(customMeditations.briefAt));
  const byOrder = new Map<string, { order: typeof orders.$inferSelect; briefs: (typeof customMeditations.$inferSelect)[] }>();
  for (const { order, brief } of rows) {
    const entry = byOrder.get(order.id) ?? { order, briefs: [] };
    if (brief) entry.briefs.push(brief);
    byOrder.set(order.id, entry);
  }
  const out: MemberCustomOrder[] = [];
  for (const { order, briefs } of byOrder.values()) {
    const { size, expiresAt } = orderAllowance(order.serviceKey, order.createdAt);
    const left = Math.max(0, size - briefs.length);
    const pack = expiresAt ? { size, left, expiresAt } : null;
    if (left > 0 && (!expiresAt || now < expiresAt)) out.push({ key: `${order.id}:open`, orderId: order.id, boughtAt: order.createdAt, pack, brief: null });
    for (const b of briefs) {
      out.push({
        key: b.id,
        orderId: order.id,
        boughtAt: order.createdAt,
        pack,
        brief: { id: b.id, callName: b.callName, intention: b.intention, answers: (b.answers as Answers | null) ?? null, briefAt: b.briefAt, dueAt: b.dueAt, deliveredAt: b.deliveredAt, crisis: b.crisis, scene: Boolean(b.player), video: !b.player && isVideoKey(b.mediaKey) },
      });
    }
  }
  return out;
}

/**
 * A buyer of a personalised meditation can sign in even without a plan (to send it and listen),
 * and so can a former Premium member with a meditation Hellen made for them (unless refunded).
 */
export async function hasCustomOrder(db: Db, userId: string): Promise<boolean> {
  const rows = await db
    .select({ id: orders.id })
    .from(orders)
    .where(and(eq(orders.userId, userId), isCustomService, eq(orders.status, "approved")))
    .limit(1);
  if (rows.length) return true;
  const premium = await db
    .select({ id: customMeditations.id })
    .from(customMeditations)
    .innerJoin(subscriptions, eq(subscriptions.id, customMeditations.subscriptionId))
    .where(and(eq(customMeditations.userId, userId), isNotNull(customMeditations.deliveredAt), ne(subscriptions.status, "revoked")))
    .limit(1);
  return premium.length > 0;
}

// ------------------------------------------------------------ included in Premium

export interface MemberPremiumBrief {
  id: string;
  callName: string;
  intention: string;
  /** The form as sent; null once erased (6 months after delivery) or for old requests. */
  answers: Answers | null;
  briefAt: Date;
  dueAt: Date;
  deliveredAt: Date | null;
  crisis: boolean;
  /** Delivered as Hellen's package (scene, voice and music). */
  scene: boolean;
  /** Delivered as a plain MP4 with images: shown with a video player. */
  video: boolean;
}

export interface PremiumCustomState {
  period: "monthly" | "yearly";
  allowance: PremiumAllowance;
  /** Payment late: the one of this month opens when Hotmart confirms the charge. */
  waitingPayment: boolean;
}

/** What Premium lets the person ask for right now, or null without a live Premium plan. */
export async function premiumCustomState(db: Db, userId: string, now: Date): Promise<(PremiumCustomState & { subscriptionId: string }) | null> {
  const plan = await currentPlan(db, userId, now);
  if (!plan || plan.tier !== "premium") return null;
  const used = await db
    .select({ cycleStart: customMeditations.cycleStart, briefAt: customMeditations.briefAt })
    .from(customMeditations)
    .where(eq(customMeditations.subscriptionId, plan.subscriptionId));
  const allowance = premiumAllowance(
    { period: plan.period, startedAt: plan.startedAt },
    used.filter((u): u is { cycleStart: Date; briefAt: Date } => u.cycleStart !== null),
    now,
  );
  const waitingPayment = plan.status === "past_due";
  return { subscriptionId: plan.subscriptionId, period: plan.period, allowance: { ...allowance, canRequest: allowance.canRequest && !waitingPayment }, waitingPayment };
}

/** Meditations Premium gave this person (any subscription, unless refunded), newest first. */
export async function memberPremiumBriefs(db: Db, userId: string): Promise<MemberPremiumBrief[]> {
  const rows = await db
    .select({ b: customMeditations })
    .from(customMeditations)
    .innerJoin(subscriptions, eq(subscriptions.id, customMeditations.subscriptionId))
    .where(and(eq(customMeditations.userId, userId), ne(subscriptions.status, "revoked")))
    .orderBy(desc(customMeditations.briefAt));
  return rows.map(({ b }) => ({ id: b.id, callName: b.callName, intention: b.intention, answers: (b.answers as Answers | null) ?? null, briefAt: b.briefAt, dueAt: b.dueAt, deliveredAt: b.deliveredAt, crisis: b.crisis, scene: Boolean(b.player), video: !b.player && isVideoKey(b.mediaKey) }));
}

export type PremiumSubmitResult = { ok: true; id: string; crisis: boolean } | { ok: false; reason: "not_premium" | "already_sent" | "waiting_payment" };

/** Saves the request of this month. The unique (subscription, cycle) index stops doubles. */
export async function submitPremiumBrief(
  db: Db,
  input: { userId: string; callName: string; intention: string; answers?: Answers; moderation: ModerationResult },
  now: Date,
): Promise<PremiumSubmitResult> {
  const state = await premiumCustomState(db, input.userId, now);
  if (!state) return { ok: false, reason: "not_premium" };
  if (state.waitingPayment) return { ok: false, reason: "waiting_payment" };
  if (!state.allowance.canRequest) return { ok: false, reason: "already_sent" };
  const crisis = input.moderation.verdict === "flag_crisis";
  return db.transaction(async (tx) => {
    const inserted = await tx
      .insert(customMeditations)
      .values({
        subscriptionId: state.subscriptionId,
        cycleStart: state.allowance.cycleStart,
        userId: input.userId,
        callName: input.callName,
        intention: input.intention,
        answers: input.answers ?? null,
        crisis,
        moderation: input.moderation,
        briefAt: now,
        dueAt: dueDate(now),
      })
      .onConflictDoNothing({ target: [customMeditations.subscriptionId, customMeditations.cycleStart] })
      .returning({ id: customMeditations.id });
    if (!inserted[0]) return { ok: false, reason: "already_sent" } as const;
    await tx.insert(auditLog).values({
      actorUserId: input.userId,
      action: "custom_brief_sent",
      subjectType: "custom_meditation",
      subjectId: inserted[0].id,
      metadata: { crisis, moderation: input.moderation.reasons, source: "premium", cycleStart: state.allowance.cycleStart.toISOString() },
    });
    return { ok: true, id: inserted[0].id, crisis } as const;
  });
}

export type SubmitResult = { ok: true; id: string; crisis: boolean } | { ok: false; reason: "not_found" | "already_sent" | "expired" };

/**
 * Saves what the buyer wants to work on. Only for their own approved order, once per meditation
 * it gives (one, or three for a pack within its year). The unique (order, slot) index stops doubles.
 */
export async function submitBrief(
  db: Db,
  input: { userId: string; orderId: string; callName: string; intention: string; answers?: Answers; moderation: ModerationResult },
  now: Date,
): Promise<SubmitResult> {
  return db.transaction(async (tx) => {
    const order = await tx
      .select({ id: orders.id, serviceKey: orders.serviceKey, createdAt: orders.createdAt })
      .from(orders)
      .where(and(eq(orders.id, input.orderId), eq(orders.userId, input.userId), isCustomService, eq(orders.status, "approved")))
      .limit(1);
    if (!order[0]) return { ok: false, reason: "not_found" } as const;
    const { size, expiresAt } = orderAllowance(order[0].serviceKey, order[0].createdAt);
    const used = (await tx.select({ n: sql<number>`count(*)::int` }).from(customMeditations).where(eq(customMeditations.orderId, input.orderId)))[0]?.n ?? 0;
    if (used >= size) return { ok: false, reason: "already_sent" } as const;
    if (expiresAt && now >= expiresAt) return { ok: false, reason: "expired" } as const;
    const crisis = input.moderation.verdict === "flag_crisis";
    const inserted = await tx
      .insert(customMeditations)
      .values({
        orderId: input.orderId,
        orderSlot: used + 1,
        userId: input.userId,
        callName: input.callName,
        intention: input.intention,
        answers: input.answers ?? null,
        crisis,
        moderation: input.moderation,
        briefAt: now,
        dueAt: dueDate(now),
      })
      .onConflictDoNothing({ target: [customMeditations.orderId, customMeditations.orderSlot] })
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
  /** Stable key for the list. */
  key: string;
  source: "order" | "premium";
  /** Payment still valid (approved order, or Premium not refunded): Hellen can deliver. */
  payOk: boolean;
  /** Order status (shop) or subscription status (Premium), for the label. */
  payStatus: string;
  boughtAt: Date;
  email: string;
  name: string | null;
  userId: string;
  brief: (typeof customMeditations.$inferSelect) | null;
  /** Where it comes from (courtesy, paid plan or shop) and that plan's or purchase's real state. */
  access: CustomAccess;
}

const rank = (r: AdminCustomRow) =>
  !r.payOk ? 4 : !r.brief ? 2 : r.brief.deliveredAt ? 3 : r.brief.crisis ? 0 : 1;

/**
 * Hellen's list: crisis first, then the ones to make (closest deadline first), then the shop
 * orders waiting for the buyer's brief, then the delivered ones, then the refunded ones.
 */
const orderAccess = (status: string): CustomAccess => ({ source: "order", status, courtesy: false, planKey: null, periodEnd: null });
const planAccess = (s: typeof subscriptions.$inferSelect): CustomAccess => ({
  source: "premium",
  status: s.status,
  courtesy: isCourtesy(s.hotmartSubscriberCode),
  planKey: s.planKey,
  periodEnd: s.currentPeriodEnd,
});

/**
 * A delivered meditation is archived once the same person asks for a newer one (owners,
 * 2026-12-22): the panel shows the newest first and keeps the older ones under «Archivadas».
 * Retention does not change (answers erased 6 months after delivery, files kept).
 */
export function archivedIds(briefs: { id: string; userId: string; briefAt: Date; deliveredAt: Date | null }[]): Set<string> {
  const newest = new Map<string, number>();
  for (const b of briefs) newest.set(b.userId, Math.max(newest.get(b.userId) ?? 0, b.briefAt.getTime()));
  return new Set(briefs.filter((b) => b.deliveredAt && b.briefAt.getTime() < newest.get(b.userId)!).map((b) => b.id));
}

/** Every personalised meditation of one person, newest first, with what is left to ask for. */
export async function personCustomSummary(db: Db, userId: string, now: Date) {
  const [briefs, balance] = await Promise.all([
    db
      .select({ id: customMeditations.id, userId: customMeditations.userId, callName: customMeditations.callName, briefAt: customMeditations.briefAt, dueAt: customMeditations.dueAt, deliveredAt: customMeditations.deliveredAt })
      .from(customMeditations)
      .where(eq(customMeditations.userId, userId))
      .orderBy(desc(customMeditations.briefAt)),
    customBalanceFor(db, userId, now),
  ]);
  const archived = archivedIds(briefs);
  return {
    briefs: briefs.map((b) => ({ ...b, archived: archived.has(b.id) })),
    delivered: briefs.filter((b) => b.deliveredAt).length,
    toCreate: briefs.filter((b) => !b.deliveredAt).length,
    toAsk: balance.left,
  };
}

export async function adminCustomList(db: Db): Promise<AdminCustomRow[]> {
  const [shop, premium] = await Promise.all([
    db
      .select({ order: orders, brief: customMeditations, email: users.email, name: users.name })
      .from(orders)
      .innerJoin(users, eq(users.id, orders.userId))
      .leftJoin(customMeditations, eq(customMeditations.orderId, orders.id))
      .where(isCustomService)
      .orderBy(desc(orders.createdAt))
      .limit(200),
    db
      .select({ brief: customMeditations, sub: subscriptions, email: users.email, name: users.name })
      .from(customMeditations)
      .innerJoin(users, eq(users.id, customMeditations.userId))
      .innerJoin(subscriptions, eq(subscriptions.id, customMeditations.subscriptionId))
      .orderBy(desc(customMeditations.briefAt))
      .limit(200),
  ]);
  const rows: AdminCustomRow[] = [
    ...shop.map((r) => ({ key: `o:${r.order.id}:${r.brief?.id ?? ""}`, source: "order" as const, payOk: r.order.status === "approved", payStatus: r.order.status, boughtAt: r.order.createdAt, email: r.email, name: r.name, userId: r.order.userId, brief: r.brief, access: orderAccess(r.order.status) })),
    ...premium.map((r) => ({ key: `p:${r.brief.id}`, source: "premium" as const, payOk: r.sub.status !== "revoked", payStatus: r.sub.status, boughtAt: r.brief.briefAt, email: r.email, name: r.name, userId: r.brief.userId, brief: r.brief, access: planAccess(r.sub) })),
  ];
  return rows.sort((x, y) => rank(x) - rank(y) || (x.brief?.dueAt.getTime() ?? Infinity) - (y.brief?.dueAt.getTime() ?? Infinity) || y.boughtAt.getTime() - x.boughtAt.getTime());
}

export async function customById(db: Db, id: string) {
  const rows = await db
    .select({ brief: customMeditations, email: users.email, name: users.name, orderStatus: orders.status, sub: subscriptions })
    .from(customMeditations)
    .innerJoin(users, eq(users.id, customMeditations.userId))
    .leftJoin(orders, eq(orders.id, customMeditations.orderId))
    .leftJoin(subscriptions, eq(subscriptions.id, customMeditations.subscriptionId))
    .where(eq(customMeditations.id, id))
    .limit(1);
  const r = rows[0];
  if (!r) return null;
  const source = r.brief.orderId ? ("order" as const) : ("premium" as const);
  const payStatus = (source === "order" ? r.orderStatus : r.sub?.status) ?? "unknown";
  const payOk = source === "order" ? payStatus === "approved" : payStatus !== "revoked" && payStatus !== "unknown";
  const access = source === "order" || !r.sub ? orderAccess(payStatus) : planAccess(r.sub);
  return { brief: r.brief, email: r.email, name: r.name, source, payStatus, payOk, access };
}

/** Storage key for a new upload (a fresh name each time, so a replaced file is never cached). */
export function uploadKey(id: string, ext: string, nonce: string): string {
  return `personalizadas/${id}/${nonce}.${ext}`;
}

/** Storage keys of a delivered package, next to its voice (personalizadas/<id>/<nonce>/voz.mp4). */
export function packageKeys(id: string, nonce: string) {
  const dir = `personalizadas/${id}/${nonce}`;
  return { voice: `${dir}/voz.mp4`, music: `${dir}/musica.mp4`, scene: `${dir}/escena.html` };
}

/** The music or scene of a package, from its voice key. */
export function packagePart(voiceKey: string, part: "music" | "scene"): string {
  return voiceKey.replace(/\/[^/]+$/, part === "music" ? "/musica.mp4" : "/escena.html");
}

/**
 * Marks the meditation as delivered with the uploaded file (and, for a package, its player data;
 * null for a plain audio file). Returns false if it does not exist.
 */
export async function deliver(db: Db, id: string, mediaKey: string, adminUserId: string, now: Date, player: PackagePlayer | null = null): Promise<boolean> {
  if (!mediaKey.startsWith(`personalizadas/${id}/`)) return false;
  return db.transaction(async (tx) => {
    const updated = await tx
      .update(customMeditations)
      .set({ mediaKey, player, deliveredAt: now, updatedAt: now })
      .where(eq(customMeditations.id, id))
      .returning({ id: customMeditations.id });
    if (!updated[0]) return false;
    await tx.insert(auditLog).values({ actorUserId: adminUserId, action: "admin_custom_delivered", subjectType: "custom_meditation", subjectId: id, metadata: { mediaKey, package: Boolean(player) } });
    return true;
  });
}

/** A shop order still approved, or a Premium subscription not refunded. */
const stillPaid = or(eq(orders.status, "approved"), and(isNotNull(subscriptions.id), ne(subscriptions.status, "revoked")));

/**
 * Storage key of a delivered meditation, only for its owner while the payment stands (an approved
 * order, or a Premium subscription that was not refunded: it stays theirs after cancelling).
 */
export async function deliveredKeyFor(db: Db, userId: string, id: string): Promise<string | null> {
  return (await deliveredFor(db, userId, id))?.key ?? null;
}

/** A delivered meditation of this member (same rule as deliveredKeyFor), with its player data. */
export async function deliveredFor(db: Db, userId: string, id: string): Promise<{ key: string; player: PackagePlayer | null; callName: string } | null> {
  const rows = await db
    .select({ key: customMeditations.mediaKey, player: customMeditations.player, callName: customMeditations.callName })
    .from(customMeditations)
    .leftJoin(orders, eq(orders.id, customMeditations.orderId))
    .leftJoin(subscriptions, eq(subscriptions.id, customMeditations.subscriptionId))
    .where(and(eq(customMeditations.id, id), eq(customMeditations.userId, userId), stillPaid))
    .limit(1);
  const r = rows[0];
  return r?.key ? { key: r.key, player: (r.player as PackagePlayer | null) ?? null, callName: r.callName } : null;
}

/** Pending briefs without delivery, for the admin summary. */
export async function pendingCustomCount(db: Db): Promise<number> {
  const rows = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(customMeditations)
    .leftJoin(orders, eq(orders.id, customMeditations.orderId))
    .leftJoin(subscriptions, eq(subscriptions.id, customMeditations.subscriptionId))
    .where(and(isNull(customMeditations.deliveredAt), stillPaid));
  return rows[0]?.n ?? 0;
}

/** Placeholder left in `intention` once the answers are erased. */
export const ERASED_INTENTION = "Tus respuestas se borraron 6 meses después de la entrega, como te prometimos.";

/**
 * Erases the form answers of meditations delivered more than answersRetentionMonths ago (daily
 * cron). The call name, dates and audio stay so the meditation is still in "Mi espacio".
 */
export async function eraseOldAnswers(db: Db, now: Date): Promise<number> {
  const before = addMonths(now, -CUSTOM_MEDITATION.answersRetentionMonths);
  const rows = await db
    .update(customMeditations)
    .set({ intention: ERASED_INTENTION, answers: null, moderation: null, updatedAt: now })
    .where(
      and(
        isNotNull(customMeditations.deliveredAt),
        lt(customMeditations.deliveredAt, before),
        or(isNotNull(customMeditations.answers), ne(customMeditations.intention, ERASED_INTENTION)),
      ),
    )
    .returning({ id: customMeditations.id });
  if (rows.length) {
    await db.insert(auditLog).values(rows.map((r) => ({ action: "custom_answers_erased", subjectType: "custom_meditation", subjectId: r.id })));
  }
  // What the person asked to change goes with the answers.
  await eraseOldChanges(db, before);
  return rows.length;
}

/** Meditations bought in the shop and not asked for yet (open slots of orders not expired). */
export function shopOpenOf(orders: MemberCustomOrder[]): number {
  return orders.filter((o) => !o.brief).reduce((n, o) => n + (o.pack ? o.pack.left : 1), 0);
}

/** What a member can still ask for, and whether they may buy another one (lib/custom-meditation/balance.ts). */
export function balanceOf(orders: MemberCustomOrder[], premium: { period: "monthly" | "yearly"; allowance: PremiumAllowance } | null): Balance {
  return customBalance({
    shopOpen: shopOpenOf(orders),
    premium: premium ? { period: premium.period, usedThisCycle: premium.allowance.usedThisCycle, yearlyLeft: premium.allowance.yearly?.left ?? null } : null,
  });
}

export async function customBalanceFor(db: Db, userId: string, now: Date = new Date()): Promise<Balance> {
  const [orders, premium] = await Promise.all([memberCustomOrders(db, userId, now), premiumCustomState(db, userId, now)]);
  return balanceOf(orders, premium);
}
