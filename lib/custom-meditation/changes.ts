/**
 * "Pedir un cambio" of a personalised meditation (owners, 2026-12-11). The person can ask Hellen
 * to change something before the delivery, or up to changeAfterDeliveryDays after it. One request
 * open at a time: another can be sent once Hellen marks the previous one as answered (she replies
 * by email, within changeReplyDays).
 */
import { and, asc, desc, eq, inArray, isNotNull, isNull, lt, ne, or } from "drizzle-orm";
import * as schema from "../../db/schema.ts";
import type { Db } from "../../db/types.ts";
import type { ModerationResult } from "../moderation/index.ts";
import { CUSTOM_MEDITATION } from "../../config/custom-meditation.ts";

const { auditLog, customChangeRequests, customMeditations, orders, subscriptions, users } = schema;
const DAY = 86_400_000;

/** Until when a change can be asked for: open before delivery; then a fixed number of days. */
export function changeWindow(b: { deliveredAt: Date | null }, now: Date): { open: boolean; until: Date | null } {
  if (!b.deliveredAt) return { open: true, until: null };
  const until = new Date(b.deliveredAt.getTime() + CUSTOM_MEDITATION.changeAfterDeliveryDays * DAY);
  return { open: now < until, until };
}

/** Latest date Hellen answers a request sent at `sentAt`. */
export const replyBy = (sentAt: Date) => new Date(sentAt.getTime() + CUSTOM_MEDITATION.changeReplyDays * DAY);

/** Checks the text; returns the Spanish error to show, or null. */
export function changeTextError(message: string): string | null {
  const t = message.trim();
  if (t.length < CUSTOM_MEDITATION.minChange) return "Cuéntale a Hellen un poco más de lo que quieres cambiar.";
  if (t.length > CUSTOM_MEDITATION.maxChange) return `Escribe como máximo ${CUSTOM_MEDITATION.maxChange} caracteres.`;
  return null;
}

/** A shop order still approved, or a Premium subscription not refunded. */
const stillPaid = or(eq(orders.status, "approved"), and(isNotNull(subscriptions.id), ne(subscriptions.status, "revoked")));

export interface ChangeView {
  id: string;
  message: string;
  afterDelivery: boolean;
  sentAt: Date;
  answeredAt: Date | null;
}

export type ChangeState =
  | { status: "can"; until: Date | null; history: ChangeView[] }
  | { status: "pending"; request: ChangeView; history: ChangeView[] }
  | { status: "closed"; until: Date | null; history: ChangeView[] };

/** What the owner sees under "¿Quieres cambiar algo?". Null if the meditation is not theirs (or no longer paid). */
export async function memberChangeState(db: Db, userId: string, customId: string, now: Date): Promise<ChangeState | null> {
  const [b] = await db
    .select({ deliveredAt: customMeditations.deliveredAt })
    .from(customMeditations)
    .leftJoin(orders, eq(orders.id, customMeditations.orderId))
    .leftJoin(subscriptions, eq(subscriptions.id, customMeditations.subscriptionId))
    .where(and(eq(customMeditations.id, customId), eq(customMeditations.userId, userId), stillPaid))
    .limit(1);
  if (!b) return null;
  const history = (await changesOf(db, customId)).map(view);
  const open = history.find((h) => !h.answeredAt);
  if (open) return { status: "pending", request: open, history };
  const w = changeWindow(b, now);
  return w.open ? { status: "can", until: w.until, history } : { status: "closed", until: w.until, history };
}

const view = (r: typeof customChangeRequests.$inferSelect): ChangeView => ({ id: r.id, message: r.message, afterDelivery: r.afterDelivery, sentAt: r.createdAt, answeredAt: r.answeredAt });

/** Every request of one meditation, oldest first. */
export function changesOf(db: Db, customId: string) {
  return db.select().from(customChangeRequests).where(eq(customChangeRequests.customMeditationId, customId)).orderBy(asc(customChangeRequests.createdAt));
}

export type ChangeSubmitResult =
  | { ok: true; id: string; crisis: boolean; callName: string; afterDelivery: boolean }
  | { ok: false; reason: "not_found" | "closed" | "pending" | "invalid" };

export async function submitChange(
  db: Db,
  input: { userId: string; customId: string; message: string; moderation: ModerationResult },
  now: Date,
): Promise<ChangeSubmitResult> {
  const message = input.message.trim();
  if (changeTextError(message)) return { ok: false, reason: "invalid" };
  const state = await memberChangeState(db, input.userId, input.customId, now);
  if (!state) return { ok: false, reason: "not_found" };
  if (state.status === "pending") return { ok: false, reason: "pending" };
  if (state.status === "closed") return { ok: false, reason: "closed" };
  const [b] = await db.select({ callName: customMeditations.callName, deliveredAt: customMeditations.deliveredAt }).from(customMeditations).where(eq(customMeditations.id, input.customId));
  const crisis = input.moderation.verdict === "flag_crisis";
  const afterDelivery = Boolean(b!.deliveredAt);
  try {
    return await db.transaction(async (tx) => {
      const [row] = await tx
        .insert(customChangeRequests)
        .values({ customMeditationId: input.customId, userId: input.userId, message, afterDelivery, crisis, moderation: input.moderation, createdAt: now })
        .returning({ id: customChangeRequests.id });
      await tx.insert(auditLog).values({
        actorUserId: input.userId,
        action: "custom_change_requested",
        subjectType: "custom_meditation",
        subjectId: input.customId,
        metadata: { request: row!.id, afterDelivery, crisis },
        createdAt: now,
      });
      return { ok: true as const, id: row!.id, crisis, callName: b!.callName, afterDelivery };
    });
  } catch (e) {
    // Two sends at once: the partial unique index keeps only one open request.
    if (String((e as { code?: string; cause?: { code?: string } }).code ?? (e as { cause?: { code?: string } }).cause?.code) === "23505") return { ok: false, reason: "pending" };
    throw e;
  }
}

/** Hellen replied by email: the person can send another one. */
export async function answerChange(db: Db, actor: string, requestId: string, now: Date): Promise<string | null> {
  return db.transaction(async (tx) => {
    const [r] = await tx
      .update(customChangeRequests)
      .set({ answeredAt: now, answeredBy: actor })
      .where(and(eq(customChangeRequests.id, requestId), isNull(customChangeRequests.answeredAt)))
      .returning({ customId: customChangeRequests.customMeditationId });
    if (!r) return null;
    await tx.insert(auditLog).values({ actorUserId: actor, action: "admin_change_answered", subjectType: "custom_meditation", subjectId: r.customId, metadata: { request: requestId }, createdAt: now });
    return r.customId;
  });
}

/** Open requests, for the panel (Resumen and Personalizadas), oldest first. */
export async function openChanges(db: Db) {
  return db
    .select({ id: customChangeRequests.id, customId: customChangeRequests.customMeditationId, sentAt: customChangeRequests.createdAt, crisis: customChangeRequests.crisis, callName: customMeditations.callName, email: users.email })
    .from(customChangeRequests)
    .innerJoin(customMeditations, eq(customMeditations.id, customChangeRequests.customMeditationId))
    .innerJoin(users, eq(users.id, customChangeRequests.userId))
    .where(isNull(customChangeRequests.answeredAt))
    .orderBy(desc(customChangeRequests.crisis), asc(customChangeRequests.createdAt));
}

/** Placeholder once the text is erased with the form answers (6 months after delivery). */
export const ERASED_CHANGE = "Borrado junto con el formulario, 6 meses después de la entrega.";

/** Erases the change texts of meditations delivered before `before` (with eraseOldAnswers). */
export async function eraseOldChanges(db: Db, before: Date): Promise<number> {
  const rows = await db
    .update(customChangeRequests)
    .set({ message: ERASED_CHANGE, moderation: null })
    .where(
      and(
        ne(customChangeRequests.message, ERASED_CHANGE),
        inArray(
          customChangeRequests.customMeditationId,
          db.select({ id: customMeditations.id }).from(customMeditations).where(and(isNotNull(customMeditations.deliveredAt), lt(customMeditations.deliveredAt, before))),
        ),
      ),
    )
    .returning({ id: customChangeRequests.id });
  return rows.length;
}

