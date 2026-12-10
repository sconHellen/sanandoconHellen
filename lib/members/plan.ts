/** The plan a person has right now, for the "Mi plan" section (pure over the database). */
import { eq } from "drizzle-orm";
import * as schema from "../../db/schema.ts";
import type { Db } from "../../db/types.ts";

export interface CurrentPlan {
  planKey: string;
  tier: "basic" | "premium";
  period: "monthly" | "yearly";
  status: string;
  /** Access lasts until this date (canceled, courtesy) — null while it renews. */
  until: Date | null;
  courtesy: boolean;
  subscriptionId: string;
  /** When the subscription started (Premium counts its monthly cycles from here). */
  startedAt: Date;
  /** End of the period already paid (next charge), when Hotmart told us. */
  periodEnd: Date | null;
  /** The member can cancel it from "Mi plan" (it renews through Hotmart). */
  cancellable: boolean;
}

/** Best plan with access now: Premium before Basic, then the one that lasts longest. */
export async function currentPlan(db: Db, userId: string, now: Date): Promise<CurrentPlan | null> {
  const subs = await db.select().from(schema.subscriptions).where(eq(schema.subscriptions.userId, userId));
  const live = subs
    .map((s) => {
      const courtesy = Boolean(s.hotmartSubscriberCode?.startsWith("cortesia:"));
      let until: Date | null | undefined;
      if (s.status === "active") until = null;
      else if (s.status === "past_due") until = s.graceUntil && s.graceUntil > now ? s.graceUntil : undefined;
      else if (s.status === "canceled") until = s.currentPeriodEnd && s.currentPeriodEnd > now ? s.currentPeriodEnd : undefined;
      const plan: CurrentPlan | null = until === undefined ? null : { planKey: s.planKey, tier: s.tier, period: s.period, status: s.status as string, until, courtesy, subscriptionId: s.id, startedAt: s.createdAt, periodEnd: s.currentPeriodEnd, cancellable: !courtesy && Boolean(s.hotmartSubscriberCode) && (s.status === "active" || s.status === "past_due") };
      return plan;
    })
    .filter((s): s is CurrentPlan => s !== null);
  live.sort((a, b) => (a.tier === b.tier ? (b.until?.getTime() ?? Infinity) - (a.until?.getTime() ?? Infinity) : a.tier === "premium" ? -1 : 1));
  return live[0] ?? null;
}
