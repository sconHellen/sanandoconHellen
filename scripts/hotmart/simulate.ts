/**
 * Sends a realistic Hotmart webhook (v2.0.0) for one of OUR plans to a deployment, signed
 * with the hottok, to test the whole flow end to end (Phase 3 acceptance on Preview).
 *
 *   npm run hotmart:simulate -- <aprobada|atrasada|reembolso|contracargo|cancelacion> <correo> [plan] [url]
 *
 *   plan: basic_monthly | basic_yearly | premium_monthly (default) | premium_yearly
 *   url:  default HOTMART_SIMULATE_URL from .env.local (e.g. the Preview webhook URL,
 *         including ?x-vercel-protection-bypass=... if the Preview is protected)
 *
 * Reads HOTMART_WEBHOOK_HOTTOK and HOTMART_SIMULATE_URL from the environment or .env.local.
 * Uses the SANDBOX references of config/plans.ts. Never point it at production.
 */
import { existsSync, readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { PLANS, type PlanKey } from "../../config/plans.ts";

if (existsSync(".env.local")) {
  for (const line of readFileSync(".env.local", "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (m && !process.env[m[1]!]) process.env[m[1]!] = m[2]!.replace(/^["']|["']$/g, "");
  }
}

const EVENTS: Record<string, string> = {
  aprobada: "PURCHASE_APPROVED",
  atrasada: "PURCHASE_DELAYED",
  reembolso: "PURCHASE_REFUNDED",
  contracargo: "PURCHASE_CHARGEBACK",
  cancelacion: "SUBSCRIPTION_CANCELLATION",
};
const [kind, email, planArg, urlArg] = process.argv.slice(2);
const planKey = (planArg ?? "premium_monthly") as PlanKey;
const url = urlArg ?? process.env.HOTMART_SIMULATE_URL;
const hottok = process.env.HOTMART_WEBHOOK_HOTTOK;

if (!kind || !EVENTS[kind] || !email || !PLANS[planKey] || !url || !hottok) {
  console.error("Uso: npm run hotmart:simulate -- <aprobada|atrasada|reembolso|contracargo|cancelacion> <correo> [plan] [url]");
  console.error("Necesita HOTMART_WEBHOOK_HOTTOK y HOTMART_SIMULATE_URL (o la url como 4.º argumento) en .env.local.");
  process.exit(1);
}
if (/sanandoconhellen\.vercel\.app\/api/.test(url) || /\/\/(www\.)?[^/]*sanando[^/]*\.(com|net|org)\//.test(url)) {
  console.error("Este script es solo para Preview/desarrollo: no lo apuntes a Production.");
  process.exit(1);
}
const ref = PLANS[planKey].hotmart.sandbox;
if (!ref.offerCode && !ref.planId) {
  console.error(`El plan ${planKey} no tiene offerCode ni planId de sandbox en config/plans.ts.`);
  process.exit(1);
}

// Stable subscriber code per email+plan, so "reembolso" hits the subscription "aprobada" created.
const subscriberCode = "SIM" + createHash("sha256").update(`${email}|${planKey}`).digest("hex").slice(0, 8).toUpperCase();
const nextCharge = Date.now() + 30 * 24 * 60 * 60 * 1000;
const event = EVENTS[kind]!;
const id = `sim-${kind}-${Date.now()}`;
const body =
  event === "SUBSCRIPTION_CANCELLATION"
    ? { id, creation_date: Date.now(), event, version: "2.0.0", data: { date_next_charge: nextCharge, product: { id: Number(ref.productId) || 0 }, subscriber: { code: subscriberCode, email }, subscription: { plan: { id: Number(ref.planId) || 0 } }, cancellation_date: Date.now() } }
    : {
        id,
        creation_date: Date.now(),
        event,
        version: "2.0.0",
        data: {
          product: { id: Number(ref.productId) || 0, name: "Simulación" },
          buyer: { email, name: "Prueba de compra" },
          purchase: { transaction: `HPSIM${subscriberCode}`, status: "APPROVED", offer: { code: ref.offerCode }, date_next_charge: nextCharge, recurrence_number: 1 },
          subscription: { status: "ACTIVE", plan: { id: Number(ref.planId) || 0 }, subscriber: { code: subscriberCode } },
        },
      };

const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json", "X-HOTMART-HOTTOK": hottok }, body: JSON.stringify(body) });
console.log(`${event} (${planKey}, ${email}, suscriptor ${subscriberCode}) → ${res.status} ${await res.text()}`);
if (!res.ok) process.exit(1);
