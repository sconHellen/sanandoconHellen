import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { CustomForm } from "@/components/custom/CustomForm";
import { getDb } from "@/db/client";
import { requireMember } from "@/lib/auth/session";
import { memberCustomOrders, premiumCustomState } from "@/lib/custom-meditation/service";

export const metadata: Metadata = { title: "Tu meditación personalizada" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Hellen's form for a personalised meditation: `slot` is the paid order it belongs to, or
 * "premium" for the one Premium includes. Anything already sent (or not theirs) goes back to Mi espacio.
 */
export default async function CustomFormPage({ params }: { params: Promise<{ slot: string }> }) {
  const member = await requireMember();
  const { slot } = await params;
  const db = getDb();
  let open = false;
  if (slot === "premium") {
    const state = await premiumCustomState(db, member.userId, new Date());
    open = Boolean(state && !state.waitingPayment && state.allowance.canRequest);
  } else if (UUID.test(slot)) {
    open = (await memberCustomOrders(db, member.userId, new Date())).some((o) => o.orderId === slot && !o.brief);
  }
  if (!open) redirect("/miembros#personalizada");
  return <CustomForm slot={slot} defaultName={member.name ?? ""} defaultEmail={member.email} />;
}
