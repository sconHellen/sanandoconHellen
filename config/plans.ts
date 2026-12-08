/**
 * SINGLE place that maps what we sell to Hotmart products/offers/plans and to what each
 * plan unlocks (brief §7.2). Changing a price, an offer or a checkout link means editing
 * this file and nothing else. See docs/HOTMART.md.
 *
 * Prices are the ones shown in the landing design, confirmed by the owner (USD; Hotmart
 * charges in the buyer's local currency).
 *
 * Each item has separate Hotmart references for the sandbox (Preview/Development) and the
 * production account, selected with HOTMART_ENV. Empty strings mean "not created yet":
 * the landing then links to the section instead of a checkout, and webhooks for unknown
 * products are stored and ignored.
 *
 * Production (2026-11-29): subscription product "A108721332M" with four offers. The numeric
 * product id and plan ids are still missing (needed only by the daily reconciliation; purchases
 * are recognised by the offer code). [PENDIENTE: productId y planId de producción; todo sandbox]
 */

export type Entitlement = "catalog" | "breathing" | "sounds" | "custom_meditation" | "community";

export type PlanKey = "basic_monthly" | "basic_yearly" | "premium_monthly" | "premium_yearly";
export type ServiceKey = "custom_meditation" | "custom_pack" | "one_on_one" | "accompaniment";
export type HotmartEnvironment = "sandbox" | "production";

/** How Hotmart identifies an item. Any non-empty field is used for matching webhooks. */
export interface HotmartRef {
  /** Product id (number shown in Hotmart; sent as data.product.id). */
  productId: string;
  /** Subscription plan id (data.subscription.plan.id; also in the subscriptions API). */
  planId: string;
  /** Offer code (data.purchase.offer.code; SWITCH_PLAN sends it as plans[].offer.key). */
  offerCode: string;
  /** Hotmart checkout link for this offer. */
  checkoutUrl: string;
  /** Offers no longer sold whose subscribers still belong to this plan (renewals, cancellations…). */
  legacyOfferCodes?: readonly string[];
}

const EMPTY: HotmartRef = { productId: "", planId: "", offerCode: "", checkoutUrl: "" };

export interface Plan {
  tier: "basic" | "premium";
  period: "monthly" | "yearly";
  /** Display price in USD (format with formatUsd). */
  priceUsd: number;
  entitlements: readonly Entitlement[];
  hotmart: Record<HotmartEnvironment, HotmartRef>;
}

const BASIC: readonly Entitlement[] = ["catalog", "breathing", "sounds"];
const PREMIUM: readonly Entitlement[] = [...BASIC, "custom_meditation", "community"];

export const PLANS: Record<PlanKey, Plan> = {
  basic_monthly: { tier: "basic", period: "monthly", priceUsd: 7.9, entitlements: BASIC, hotmart: { sandbox: { ...EMPTY }, production: { productId: "", planId: "", offerCode: "yc23g95u", checkoutUrl: "https://pay.hotmart.com/A108721332M?off=yc23g95u" } } },
  basic_yearly: { tier: "basic", period: "yearly", priceUsd: 49, entitlements: BASIC, hotmart: { sandbox: { ...EMPTY }, production: { productId: "", planId: "", offerCode: "a0a6ror5", checkoutUrl: "https://pay.hotmart.com/A108721332M?off=a0a6ror5" } } },
  premium_monthly: { tier: "premium", period: "monthly", priceUsd: 14.9, entitlements: PREMIUM, hotmart: { sandbox: { ...EMPTY }, production: { productId: "", planId: "", offerCode: "3kr9st7c", checkoutUrl: "https://pay.hotmart.com/A108721332M?off=3kr9st7c" } } },
  // 99 USD again in Hellen's plans of 2026-12-08 (second proposal): back to offer "cdkqp2yu"
  // (confirmed by the owner). The 149 USD offer "zsf0odvf" is still recognised, just in case.
  premium_yearly: { tier: "premium", period: "yearly", priceUsd: 99, entitlements: PREMIUM, hotmart: { sandbox: { ...EMPTY }, production: { productId: "", planId: "", offerCode: "cdkqp2yu", checkoutUrl: "https://pay.hotmart.com/A108721332M?off=cdkqp2yu", legacyOfferCodes: ["zsf0odvf"] } } },
};

/**
 * Plans on sale, in the order the landing shows them (Hellen's plans of 2026-12-08: Premium is
 * yearly only). Premium monthly stays in PLANS for the people already subscribed to it.
 */
export const PLANS_ON_SALE: readonly PlanKey[] = ["basic_monthly", "basic_yearly", "premium_yearly"];

/** Public names and taglines of the plans (Hellen, 2026-12-08: Básico is now "Bienestar"). */
export const PLAN_DISPLAY = {
  basic: { name: "Bienestar", tagline: "Tu espacio de calma cotidiana" },
  premium: { name: "Premium", tagline: "Una experiencia creada para ti" },
} as const;

/** Premium members pay this much less on 1:1 sessions (landing design). */
export const PREMIUM_SESSION_DISCOUNT = 0.15;

export interface Service {
  /** null = no fixed price (contact via WhatsApp). */
  priceUsd: number | null;
  hotmart: Record<HotmartEnvironment, HotmartRef>;
}

// One-off services, as listed in the landing design (confirmed by the owner).
export const SERVICES: Record<ServiceKey, Service> = {
  // Production product "I108842216S" (ID 9180377), two offers: this one (base price, 25 USD) and the
  // pack below. Recognised by its offer code; any other offer of the product counts as this one.
  custom_meditation: { priceUsd: 25, hotmart: { sandbox: { ...EMPTY }, production: { productId: "9180377", planId: "", offerCode: "2e926qgs", checkoutUrl: "https://pay.hotmart.com/I108842216S?off=2e926qgs" } } },
  // Three personalised meditations to ask for within a year of the purchase (config/custom-meditation.ts).
  // Offer "bbvtuzdt" of the same product: recognised by the offer code only (no productId here, so a
  // bare product id still means one meditation).
  custom_pack: { priceUsd: 65, hotmart: { sandbox: { ...EMPTY }, production: { productId: "", planId: "", offerCode: "bbvtuzdt", checkoutUrl: "https://pay.hotmart.com/I108842216S?off=bbvtuzdt" } } },
  one_on_one: { priceUsd: 55, hotmart: { sandbox: { ...EMPTY }, production: { ...EMPTY } } }, // booked via Calendly after payment
  accompaniment: { priceUsd: null, hotmart: { sandbox: { ...EMPTY }, production: { ...EMPTY } } }, // contact via WhatsApp (config/contact.ts)
};

/** Days a subscriber keeps access after a payment is late (PURCHASE_DELAYED). Confirmed 2026-11-29. */
export const GRACE_DAYS = 5;

export function hotmartEnvironment(env: Record<string, string | undefined> = process.env): HotmartEnvironment {
  return env.HOTMART_ENV?.trim().toLowerCase() === "production" ? "production" : "sandbox";
}

/** Checkout link for the current environment, or the given fallback anchor when not set yet. */
export function checkoutHref(item: Plan | Service, fallback: string, env: HotmartEnvironment = hotmartEnvironment()): string {
  return item.hotmart[env].checkoutUrl || fallback;
}

export type CatalogMatch = { kind: "plan"; key: PlanKey } | { kind: "service"; key: ServiceKey };

const same = (a: string, b: string | number | undefined | null) => a !== "" && b !== undefined && b !== null && a === String(b);

/**
 * Finds which plan or service a Hotmart event refers to. The offer code is the most specific
 * signal; then the plan id; a bare product id only matches one-off services (a subscription
 * product has several plans, so it is ambiguous on its own).
 */
export function matchHotmart(
  ref: { offerCode?: string | null; planId?: string | number | null; productId?: string | number | null },
  env: HotmartEnvironment,
): CatalogMatch | null {
  const plans = Object.entries(PLANS) as [PlanKey, Plan][];
  const services = Object.entries(SERVICES) as [ServiceKey, Service][];
  for (const [key, p] of plans) if (same(p.hotmart[env].offerCode, ref.offerCode)) return { kind: "plan", key };
  for (const [key, p] of plans) if (p.hotmart[env].legacyOfferCodes?.some((c) => same(c, ref.offerCode))) return { kind: "plan", key };
  for (const [key, s] of services) if (same(s.hotmart[env].offerCode, ref.offerCode)) return { kind: "service", key };
  for (const [key, p] of plans) if (same(p.hotmart[env].planId, ref.planId)) return { kind: "plan", key };
  for (const [key, s] of services) if (same(s.hotmart[env].productId, ref.productId)) return { kind: "service", key };
  return null;
}

/** Product ids of our subscription plans (used by the daily reconciliation). */
export function subscriptionProductIds(env: HotmartEnvironment): string[] {
  return [...new Set(Object.values(PLANS).map((p) => p.hotmart[env].productId).filter(Boolean))];
}

/** Yearly price expressed per month, e.g. 49 → 4.08 ("Como pagar 4,08 al mes"). */
export function monthlyEquivalent(yearlyUsd: number): number {
  return Math.round((yearlyUsd / 12) * 100) / 100;
}

/** Spanish formatting with a decimal comma: 7.9 → "7,90", 49 → "49". */
export function formatUsd(value: number): string {
  return Number.isInteger(value)
    ? String(value)
    : value.toLocaleString("es-ES", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}
