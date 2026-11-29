/**
 * Daily reconciliation (pure planning): compares Hotmart's subscriptions with ours and
 * returns the effects that fix differences caused by lost webhooks.
 * Refunds/chargebacks ("revoked") are never undone here: they come from Hotmart events.
 */
import { GRACE_DAYS, matchHotmart, type HotmartEnvironment, type PlanKey } from "../../config/plans.ts";
import type { HotmartSubscriptionItem } from "./client.ts";
import type { Effect, SubscriptionStatus } from "./effects.ts";

export interface LocalSubscription {
  hotmartSubscriberCode: string | null;
  status: string;
  planKey: string;
  currentPeriodEnd: Date | null;
}

const DAY = 24 * 60 * 60 * 1000;

export function mapHotmartStatus(status: string): SubscriptionStatus | null {
  switch (status) {
    case "ACTIVE":
      return "active";
    case "DELAYED":
    case "OVERDUE":
      return "past_due";
    case "CANCELLED_BY_CUSTOMER":
    case "CANCELLED_BY_SELLER":
    case "CANCELLED_BY_ADMIN":
      return "canceled";
    case "INACTIVE":
      return "expired";
    default:
      return null; // STARTED or unknown: wait for the webhook
  }
}

/** The docs say milliseconds but the sample shows seconds: accept both. */
export function epochToDate(v: number | undefined): Date | null {
  if (!v || !Number.isFinite(v)) return null;
  return new Date(v < 1e12 ? v * 1000 : v);
}

export interface ReconcilePlan {
  effects: Effect[];
  created: number;
  updated: number;
  unchanged: number;
  skipped: number;
}

export function planReconciliation(
  remote: HotmartSubscriptionItem[],
  local: LocalSubscription[],
  env: HotmartEnvironment,
  now: Date,
  graceDays = GRACE_DAYS,
): ReconcilePlan {
  const byCode = new Map(local.filter((s) => s.hotmartSubscriberCode).map((s) => [s.hotmartSubscriberCode!, s]));
  const plan: ReconcilePlan = { effects: [], created: 0, updated: 0, unchanged: 0, skipped: 0 };

  for (const item of remote) {
    const status = mapHotmartStatus(item.status);
    const match = matchHotmart({ planId: item.plan?.id }, env);
    if (!status || !match || match.kind !== "plan" || !item.subscriber_code) {
      plan.skipped++;
      continue;
    }
    const planKey: PlanKey = match.key;
    const periodEnd = epochToDate(item.date_next_charge);
    const graceUntil = status === "past_due" ? new Date((periodEnd?.getTime() ?? now.getTime()) + graceDays * DAY) : null;
    const mine = byCode.get(item.subscriber_code);

    if (!mine) {
      const stillUseful = status === "active" || status === "past_due" || (status === "canceled" && periodEnd !== null && periodEnd > now);
      const email = item.subscriber?.email?.trim().toLowerCase();
      if (!stillUseful || !email) {
        plan.skipped++;
        continue;
      }
      plan.effects.push({ type: "subscription.upsert", subscriberCode: item.subscriber_code, email, name: item.subscriber?.name, planKey, status, periodEnd, graceUntil, transaction: item.transaction });
      plan.created++;
      continue;
    }

    if (mine.status === "revoked") {
      plan.unchanged++;
      continue;
    }
    const sameEnd = (mine.currentPeriodEnd?.getTime() ?? null) === (periodEnd?.getTime() ?? null);
    if (mine.status === status && mine.planKey === planKey && (sameEnd || !periodEnd)) {
      plan.unchanged++;
      continue;
    }
    plan.effects.push({ type: "subscription.update", subscriberCode: item.subscriber_code, status, planKey, periodEnd, graceUntil });
    plan.updated++;
  }
  return plan;
}
