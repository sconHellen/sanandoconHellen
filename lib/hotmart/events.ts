/**
 * Hotmart webhook v2.0.0 payloads (verified against developers.hotmart.com, 2026-11-29;
 * see docs/HOTMART.md → "Referencia de la API"). Pure helpers: parsing, field extraction and
 * data minimisation (GDPR: we keep only what the access logic needs).
 */

export const PURCHASE_EVENTS = [
  "PURCHASE_APPROVED",
  "PURCHASE_COMPLETE",
  "PURCHASE_CANCELED",
  "PURCHASE_REFUNDED",
  "PURCHASE_CHARGEBACK",
  "PURCHASE_PROTEST",
  "PURCHASE_DELAYED",
  "PURCHASE_EXPIRED",
  "PURCHASE_BILLET_PRINTED",
] as const;
export const SUBSCRIPTION_EVENTS = ["SUBSCRIPTION_CANCELLATION", "SWITCH_PLAN", "UPDATE_SUBSCRIPTION_CHARGE_DATE"] as const;
export type HotmartEventName = (typeof PURCHASE_EVENTS)[number] | (typeof SUBSCRIPTION_EVENTS)[number];

type Json = Record<string, unknown>;

export interface HotmartEvent {
  /** Unique event id (idempotency key). */
  id: string;
  /** Event name; unknown names are kept as plain strings and ignored. */
  event: string;
  version: string;
  creationDate: number | null;
  data: Json;
}

const obj = (v: unknown): Json | undefined => (v && typeof v === "object" && !Array.isArray(v) ? (v as Json) : undefined);
const str = (v: unknown): string | undefined => (typeof v === "string" && v.trim() ? v.trim() : typeof v === "number" ? String(v) : undefined);
const num = (v: unknown): number | undefined => (typeof v === "number" && Number.isFinite(v) ? v : undefined);
const at = (o: unknown, ...path: string[]): unknown => path.reduce<unknown>((cur, k) => obj(cur)?.[k], o);

export function isKnownEvent(name: string): name is HotmartEventName {
  return (PURCHASE_EVENTS as readonly string[]).includes(name) || (SUBSCRIPTION_EVENTS as readonly string[]).includes(name);
}

export function parseHotmartEvent(raw: unknown): { ok: true; event: HotmartEvent } | { ok: false; error: string } {
  const o = obj(raw);
  if (!o) return { ok: false, error: "body is not a JSON object" };
  const id = str(o.id);
  const event = str(o.event);
  const data = obj(o.data);
  if (!id || id.length > 200) return { ok: false, error: "missing or invalid id" };
  if (!event || event.length > 100) return { ok: false, error: "missing or invalid event" };
  if (!data) return { ok: false, error: "missing data" };
  return { ok: true, event: { id, event, version: str(o.version) ?? "", creationDate: num(o.creation_date) ?? null, data } };
}

/** Dates arrive as epoch milliseconds or as ISO strings depending on the event. */
export function toDate(v: unknown): Date | null {
  if (typeof v === "number" && Number.isFinite(v) && v > 0) return new Date(v);
  if (typeof v === "string" && v.trim()) {
    const t = Date.parse(v);
    return Number.isNaN(t) ? null : new Date(t);
  }
  return null;
}

/** The fields the access logic needs, whatever the event shape. */
export interface EventFacts {
  email?: string;
  name?: string;
  subscriberCode?: string;
  transaction?: string;
  offerCode?: string;
  planId?: string;
  productId?: string;
  dateNextCharge: Date | null;
  subscriptionStatus?: string;
  /** Our checkout consent, sent to Hotmart as the "sck" link parameter (lib/checkout/consent.ts). */
  sck?: string;
}

export function extractFacts(e: HotmartEvent): EventFacts {
  const d = e.data;
  const currentPlan = Array.isArray(d.plans) ? (d.plans as unknown[]).map(obj).find((p) => p?.current === true) : undefined;
  return {
    email: (str(at(d, "buyer", "email")) ?? str(at(d, "subscriber", "email")) ?? str(at(d, "subscription", "user", "email")))?.toLowerCase(),
    name: str(at(d, "buyer", "name")) ?? str(at(d, "subscriber", "name")),
    subscriberCode:
      str(at(d, "subscription", "subscriber", "code")) ?? str(at(d, "subscriber", "code")) ?? str(at(d, "subscription", "subscriber_code")),
    transaction: str(at(d, "purchase", "transaction")),
    offerCode: str(at(d, "purchase", "offer", "code")) ?? str(at(currentPlan, "offer", "key")) ?? str(at(d, "plan", "offer", "code")),
    planId: str(at(d, "subscription", "plan", "id")) ?? str(at(currentPlan, "id")) ?? str(at(d, "plan", "id")),
    productId: str(at(d, "product", "id")) ?? str(at(d, "subscription", "product", "id")),
    dateNextCharge: toDate(at(d, "purchase", "date_next_charge")) ?? toDate(d.date_next_charge) ?? toDate(at(d, "subscription", "date_next_charge")),
    subscriptionStatus: str(at(d, "subscription", "status")),
    sck: str(at(d, "purchase", "origin", "sck")),
  };
}

const pick = (o: unknown, keys: string[]): Json | undefined => {
  const src = obj(o);
  if (!src) return undefined;
  const out: Json = {};
  for (const k of keys) if (src[k] !== undefined) out[k] = src[k];
  return Object.keys(out).length ? out : undefined;
};

/**
 * Minimised copy for storage: identifiers, status, plan/offer and dates only.
 * Drops addresses, documents, phones, payment details, commissions, affiliates and shipping.
 */
export function minimizePayload(e: HotmartEvent): Json {
  const d = e.data;
  const purchase = obj(d.purchase);
  const subscription = obj(d.subscription);
  const data: Json = {
    product: pick(d.product, ["id", "ucode", "name"]),
    buyer: pick(d.buyer, ["email", "name"]),
    purchase: purchase && {
      ...pick(purchase, ["transaction", "status", "recurrence_number", "date_next_charge", "approved_date", "order_date"]),
      offer: pick(purchase.offer, ["code", "name"]),
      origin: pick(purchase.origin, ["sck"]),
      price: pick(purchase.price, ["value", "currency_value"]),
    },
    subscription: subscription && {
      ...pick(subscription, ["id", "status", "subscriber_code", "date_next_charge", "old_charge_day", "new_charge_day"]),
      plan: pick(subscription.plan, ["id", "name"]),
      subscriber: pick(subscription.subscriber, ["code"]),
      product: pick(subscription.product, ["id", "name"]),
      user: pick(subscription.user, ["email"]),
    },
    subscriber: pick(d.subscriber, ["code", "email", "name"]),
    plan: d.plan ? { ...pick(d.plan, ["id", "name"]), offer: pick(obj(d.plan)?.offer, ["code"]) } : undefined,
    plans: Array.isArray(d.plans) ? (d.plans as unknown[]).map((p) => ({ ...pick(p, ["id", "name", "current"]), offer: pick(obj(p)?.offer, ["key"]) })) : undefined,
    date_next_charge: d.date_next_charge,
    cancellation_date: d.cancellation_date,
    switch_plan_date: d.switch_plan_date,
  };
  for (const k of Object.keys(data)) if (data[k] === undefined) delete data[k];
  return { id: e.id, event: e.event, version: e.version, creation_date: e.creationDate, data };
}
