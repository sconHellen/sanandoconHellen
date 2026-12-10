/**
 * What each Hotmart event does to our data (pure, unit-tested). The table in
 * docs/HOTMART.md mirrors this function; keep both in sync.
 */
import { GRACE_DAYS, PLANS, matchHotmart, type Entitlement, type HotmartEnvironment, type PlanKey, type ServiceKey } from "../../config/plans.ts";
import { consentIdFromSck } from "../checkout/consent.ts";
import { extractFacts, isKnownEvent, type HotmartEvent } from "./events.ts";

export type SubscriptionStatus = "active" | "past_due" | "canceled" | "revoked" | "expired";
export type OrderStatus = "approved" | "refunded" | "chargeback" | "canceled" | "expired" | "disputed";

export type Effect =
  | {
      /** Create or update the subscription (and its user) identified by subscriberCode. */
      type: "subscription.upsert";
      subscriberCode: string;
      email: string;
      name?: string;
      planKey: PlanKey;
      status: SubscriptionStatus;
      periodEnd: Date | null;
      graceUntil: Date | null;
      transaction?: string;
    }
  | {
      /** Update an existing subscription only (no-op if we do not know it). */
      type: "subscription.update";
      subscriberCode: string;
      status?: SubscriptionStatus;
      planKey?: PlanKey;
      periodEnd?: Date | null;
      graceUntil?: Date | null;
      /** Apply only when the current status is one of these. */
      onlyIfStatus?: SubscriptionStatus[];
    }
  | { type: "order.upsert"; transaction: string; email: string; name?: string; serviceKey: ServiceKey; status: OrderStatus }
  /** Log out every session of the subscriber (refund/chargeback). Sessions arrive in Phase 4. */
  | { type: "sessions.revoke"; subscriberCode: string }
  /** Flag for a human to review in the admin panel. */
  | { type: "review"; reason: string }
  /** Tie the consent given before paying (its id came back as "sck") to the buyer. */
  | { type: "consent.link"; consentId: string; email: string; transaction?: string };

export interface EffectPlan {
  effects: Effect[];
  /** Set when the event is stored but intentionally changes nothing. */
  ignored?: string;
}

const DAY = 24 * 60 * 60 * 1000;

export function planEffects(e: HotmartEvent, env: HotmartEnvironment, now: Date, graceDays = GRACE_DAYS): EffectPlan {
  if (!isKnownEvent(e.event)) return { effects: [], ignored: `unknown event ${e.event}` };
  if (e.event === "PURCHASE_BILLET_PRINTED") return { effects: [], ignored: "informative event (payment slip printed)" };

  const f = extractFacts(e);
  const match = matchHotmart({ offerCode: f.offerCode, planId: f.planId, productId: f.productId }, env);

  // Subscription lifecycle events identify the subscriber directly.
  if (e.event === "SUBSCRIPTION_CANCELLATION") {
    if (!f.subscriberCode) return { effects: [], ignored: "cancellation without subscriber code" };
    // Access continues until the end of the period already paid (date_next_charge).
    return { effects: [{ type: "subscription.update", subscriberCode: f.subscriberCode, status: "canceled", periodEnd: f.dateNextCharge, graceUntil: null }] };
  }
  if (e.event === "UPDATE_SUBSCRIPTION_CHARGE_DATE") {
    if (!f.subscriberCode) return { effects: [], ignored: "charge-date change without subscriber code" };
    return { effects: [{ type: "subscription.update", subscriberCode: f.subscriberCode, periodEnd: f.dateNextCharge }] };
  }
  if (e.event === "SWITCH_PLAN") {
    if (!f.subscriberCode) return { effects: [], ignored: "plan switch without subscriber code" };
    if (!match || match.kind !== "plan") return { effects: [], ignored: "plan switch to a plan that is not in config/plans.ts" };
    return { effects: [{ type: "subscription.update", subscriberCode: f.subscriberCode, planKey: match.key, periodEnd: f.dateNextCharge }] };
  }

  // Purchase events: subscriptions or one-off services.
  if (!match) return { effects: [], ignored: "product/offer not in config/plans.ts" };

  if (match.kind === "service") {
    if (!f.transaction || !f.email) return { effects: [], ignored: "service purchase without transaction or email" };
    const status: OrderStatus | null =
      e.event === "PURCHASE_APPROVED" || e.event === "PURCHASE_COMPLETE"
        ? "approved"
        : e.event === "PURCHASE_REFUNDED"
          ? "refunded"
          : e.event === "PURCHASE_CHARGEBACK"
            ? "chargeback"
            : e.event === "PURCHASE_CANCELED"
              ? "canceled"
              : e.event === "PURCHASE_EXPIRED"
                ? "expired"
                : e.event === "PURCHASE_PROTEST"
                  ? "disputed"
                  : null;
    if (!status) return { effects: [], ignored: `${e.event} does not apply to one-off services` };
    const effects: Effect[] = [{ type: "order.upsert", transaction: f.transaction, email: f.email, name: f.name, serviceKey: match.key, status }];
    const consentId = consentIdFromSck(f.sck);
    if (status === "approved" && consentId) effects.push({ type: "consent.link", consentId, email: f.email, transaction: f.transaction });
    if (status === "disputed") effects.push({ type: "review", reason: `Reclamo abierto en ${match.key} (${f.transaction})` });
    return { effects };
  }

  const planKey = match.key;
  if (!f.subscriberCode) return { effects: [], ignored: "subscription purchase without subscriber code" };
  const code = f.subscriberCode;

  switch (e.event) {
    case "PURCHASE_APPROVED":
    case "PURCHASE_COMPLETE": {
      if (!f.email) return { effects: [], ignored: "approved purchase without buyer email" };
      const consentId = consentIdFromSck(f.sck);
      return {
        effects: [
          { type: "subscription.upsert", subscriberCode: code, email: f.email, name: f.name, planKey, status: "active", periodEnd: f.dateNextCharge, graceUntil: null, transaction: f.transaction },
          ...(consentId ? [{ type: "consent.link" as const, consentId, email: f.email, transaction: f.transaction }] : []),
        ],
      };
    }
    case "PURCHASE_DELAYED": {
      // Late payment: keep access for GRACE_DAYS, then it lapses.
      const graceUntil = new Date(now.getTime() + graceDays * DAY);
      if (!f.email) return { effects: [{ type: "subscription.update", subscriberCode: code, status: "past_due", graceUntil }] };
      return {
        effects: [{ type: "subscription.upsert", subscriberCode: code, email: f.email, name: f.name, planKey, status: "past_due", periodEnd: f.dateNextCharge, graceUntil }],
      };
    }
    case "PURCHASE_REFUNDED":
    case "PURCHASE_CHARGEBACK":
      // Money returned: access removed immediately and every session closed.
      return {
        effects: [
          { type: "subscription.update", subscriberCode: code, status: "revoked", graceUntil: null },
          { type: "sessions.revoke", subscriberCode: code },
        ],
      };
    case "PURCHASE_CANCELED":
      // Payment refused (signup or renewal): no paid period to honour.
      return { effects: [{ type: "subscription.update", subscriberCode: code, status: "expired", graceUntil: null }] };
    case "PURCHASE_EXPIRED":
      // Unpaid slip/Pix expired: ends a late subscription, never an active one.
      return { effects: [{ type: "subscription.update", subscriberCode: code, status: "expired", graceUntil: null, onlyIfStatus: ["past_due"] }] };
    case "PURCHASE_PROTEST":
      // Buyer opened a claim: access unchanged until resolved; flagged for review.
      return { effects: [{ type: "review", reason: `Reclamo abierto en la suscripción ${code}` }] };
    default:
      return { effects: [], ignored: `${e.event} not handled for subscriptions` };
  }
}

export interface SubscriptionState {
  planKey: PlanKey;
  status: SubscriptionStatus;
  periodEnd: Date | null;
  graceUntil: Date | null;
}

/**
 * Entitlements a user holds, derived from ALL their subscriptions (so revoking one never
 * removes what another still grants). null expiry = while the subscription stays active.
 */
export function deriveEntitlements(subs: SubscriptionState[], now: Date): Map<Entitlement, Date | null> {
  const out = new Map<Entitlement, Date | null>();
  for (const s of subs) {
    let expires: Date | null | undefined;
    if (s.status === "active") expires = null;
    else if (s.status === "past_due") expires = s.graceUntil && s.graceUntil > now ? s.graceUntil : undefined;
    else if (s.status === "canceled") expires = s.periodEnd && s.periodEnd > now ? s.periodEnd : undefined;
    else expires = undefined; // revoked / expired
    if (expires === undefined) continue;
    for (const key of PLANS[s.planKey].entitlements) {
      const prev = out.get(key);
      if (prev === null) continue; // already unlimited
      if (expires === null || prev === undefined || expires > prev) out.set(key, expires);
    }
  }
  return out;
}
