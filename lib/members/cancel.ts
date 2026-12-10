/**
 * "Cancelar mi plan" (2026-12-10): the member cancels the renewal from "Mi plan". Hotmart stops
 * the charges (its cancel API); access stays until the end of the period already paid, exactly
 * as when the SUBSCRIPTION_CANCELLATION webhook arrives (which still comes and changes nothing more).
 */
import { and, eq } from "drizzle-orm";
import * as schema from "../../db/schema.ts";
import type { Db } from "../../db/types.ts";
import type { CancelResult } from "../hotmart/client.ts";
import { applyEffects } from "../hotmart/repo.ts";

const { auditLog, subscriptions } = schema;

export type CancelOutcome = { ok: true; until: Date | null } | { ok: false; reason: "not_found" | "not_cancellable" | "hotmart" };

export async function cancelPlan(
  db: Db,
  userId: string,
  subscriptionId: string,
  cancel: (codes: string[]) => Promise<CancelResult>,
  now: Date,
): Promise<CancelOutcome> {
  const [sub] = await db.select().from(subscriptions).where(and(eq(subscriptions.id, subscriptionId), eq(subscriptions.userId, userId)));
  if (!sub) return { ok: false, reason: "not_found" };
  const code = sub.hotmartSubscriberCode;
  if (!code || code.startsWith("cortesia:") || (sub.status !== "active" && sub.status !== "past_due")) return { ok: false, reason: "not_cancellable" };

  let result: CancelResult;
  try {
    result = await cancel([code]);
  } catch (e) {
    console.error(`[cancel] Hotmart cancel failed for subscription ${sub.id}: ${e instanceof Error ? e.message : e}`);
    return { ok: false, reason: "hotmart" };
  }
  const done = result.cancelled.find((c) => c.code === code);
  if (!done) {
    console.error(`[cancel] Hotmart did not cancel subscription ${sub.id}: ${result.failed.find((f) => f.code === code)?.error ?? "not in the answer"}`);
    return { ok: false, reason: "hotmart" };
  }
  const until = done.nextCharge ?? sub.currentPeriodEnd;
  await db.transaction(async (tx) => {
    await applyEffects(tx, [{ type: "subscription.update", subscriberCode: code, status: "canceled", periodEnd: until, graceUntil: null }], now, "member-cancel");
    await tx.insert(auditLog).values({ actorUserId: userId, action: "plan_canceled_by_member", subjectType: "subscription", subjectId: sub.id, metadata: { planKey: sub.planKey } });
  });
  return { ok: true, until };
}
