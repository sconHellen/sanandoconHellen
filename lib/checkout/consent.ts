/**
 * "Antes de continuar" before Hotmart (Hellen's design of 2026-12-10), pure and unit-tested:
 * what each item shows, which boxes are required, and how the consent id travels to Hotmart
 * (sck parameter) and back in the purchase webhook.
 */
import { PLANS, SERVICES, formatUsd, type PlanKey, type ServiceKey } from "../../config/plans.ts";

export type CheckoutItem = "basic_monthly" | "basic_yearly" | "premium_yearly" | "custom_meditation" | "custom_pack";
export const CHECKOUT_ITEMS: readonly CheckoutItem[] = ["basic_monthly", "basic_yearly", "premium_yearly", "custom_meditation", "custom_pack"];
export const isCheckoutItem = (v: string): v is CheckoutItem => (CHECKOUT_ITEMS as readonly string[]).includes(v);

export type CheckKey = "age" | "health" | "terms" | "withdrawal";

export interface CheckoutView {
  kind: "plan" | "custom";
  eyebrow: string;
  title: string;
  /** "Anual Premium · se renueva cada año". */
  summary: string;
  price: string;
  checks: readonly CheckKey[];
  cta: string;
  note: string;
}

const PLAN_NAMES: Record<Extract<CheckoutItem, PlanKey>, string> = {
  basic_monthly: "Mensual",
  basic_yearly: "Anual Bienestar",
  premium_yearly: "Anual Premium",
};

export function checkoutView(item: CheckoutItem): CheckoutView {
  if (item === "custom_meditation" || item === "custom_pack") {
    const pack = item === "custom_pack";
    return {
      kind: "custom",
      eyebrow: "Un paso antes de pagar",
      title: pack ? "Antes de pedir tus meditaciones" : "Antes de pedir tu meditación",
      summary: pack ? "Paquete de 3 meditaciones · pago único" : "1 meditación personalizada · pago único",
      price: `${formatUsd(SERVICES[item].priceUsd ?? 0)} USD`,
      checks: ["age", "health", "terms"],
      cta: "Continuar al pago",
      note: "Después del pago te llega un correo para contarle a Hellen tu historia. Recibirás tu audio MP3 en tu correo en un máximo de 8 días desde que envíes el formulario. Como se crea a medida, una vez que Hellen empieza a prepararla no se puede devolver.",
    };
  }
  const plan = PLANS[item];
  return {
    kind: "plan",
    eyebrow: "Un paso antes de empezar",
    title: "Antes de continuar con tu plan",
    summary: `${PLAN_NAMES[item]} · se renueva cada ${plan.period === "yearly" ? "año" : "mes"}`,
    price: `${formatUsd(plan.priceUsd)} USD`,
    checks: ["age", "health", "terms", "withdrawal"],
    cta: "Continuar al pago seguro",
    note: "Se renueva automáticamente. Puedes cancelar cuando quieras desde tu cuenta de Hotmart, en Mis compras.",
  };
}

/** The Hotmart item (plan or service) behind a checkout item. */
export const hotmartItemOf = (item: CheckoutItem) => (item === "custom_meditation" || item === "custom_pack" ? SERVICES[item as ServiceKey] : PLANS[item as PlanKey]);

/** Ticked boxes from the form, or the first one missing. */
export function readChecks(item: CheckoutItem, get: (k: string) => unknown): { ok: true; checks: CheckKey[] } | { ok: false; missing: CheckKey } {
  const required = checkoutView(item).checks;
  for (const k of required) if (get(k) !== "on") return { ok: false, missing: k };
  return { ok: true, checks: [...required] };
}

/** Consent id → Hotmart "sck" value (letters and digits only) and back. */
export const sckOf = (consentId: string) => `c${consentId.replace(/-/g, "")}`;
export function consentIdFromSck(sck: string | undefined | null): string | null {
  const m = /^c([0-9a-f]{32})$/i.exec(sck?.trim() ?? "");
  if (!m) return null;
  const h = m[1]!.toLowerCase();
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

/** The checkout link with the consent id added (keeps the offer parameter). */
export function withSck(checkoutUrl: string, consentId: string): string {
  const u = new URL(checkoutUrl);
  u.searchParams.set("sck", sckOf(consentId));
  return u.toString();
}
