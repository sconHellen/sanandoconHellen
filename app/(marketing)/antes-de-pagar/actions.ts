"use server";

import { createHash } from "node:crypto";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { hotmartEnvironment } from "@/config/plans";
import { getDb } from "@/db/client";
import * as schema from "@/db/schema";
import { hotmartItemOf, isCheckoutItem, readChecks, withSck } from "@/lib/checkout/consent";
import { consentVersions } from "@/lib/legal/versions";
import { rateLimit } from "@/lib/rate-limit";

export interface ConsentState {
  error?: string;
}

/**
 * "Antes de continuar": checks the required boxes on the server, keeps the consent (item, boxes,
 * text versions, time) and sends the person to Hotmart with its id as "sck", so the purchase
 * webhook can tie it to the buyer. Server Actions are POST-only and Next.js checks the Origin
 * header, which protects this form against CSRF.
 */
export async function startCheckout(_prev: ConsentState, formData: FormData): Promise<ConsentState> {
  const item = String(formData.get("item") ?? "");
  if (!isCheckoutItem(item)) return { error: "No encontramos ese plan. Vuelve a los planes y elige de nuevo." };
  const checks = readChecks(item, (k) => formData.get(k));
  if (!checks.ok) return { error: "Para continuar, marca todas las casillas." };
  const checkout = hotmartItemOf(item).hotmart[hotmartEnvironment()].checkoutUrl;
  if (!checkout) return { error: "Este pago todavía no está disponible. Inténtalo más tarde." };

  const ip = (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  // Only a hash of the IP is used as the limiter key; it is never stored.
  const ipKey = createHash("sha256").update(ip).digest("hex").slice(0, 32);
  if (!(await rateLimit(`consent:ip:${ipKey}`, 20, 600)).allowed) {
    return { error: "Has hecho varios intentos seguidos. Espera unos minutos y vuelve a probar." };
  }

  let target = checkout;
  try {
    const [row] = await getDb()
      .insert(schema.checkoutConsents)
      .values({ item, checks: checks.checks, versions: consentVersions() })
      .returning({ id: schema.checkoutConsents.id });
    target = withSck(checkout, row!.id);
  } catch (e) {
    // Never block a purchase because the record could not be saved; the boxes were ticked.
    console.error(`[consent] could not save the checkout consent: ${e instanceof Error ? e.message : e}`);
  }
  redirect(target);
}
