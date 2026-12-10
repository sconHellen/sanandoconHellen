"use server";

import { redirect } from "next/navigation";
import { getDb } from "@/db/client";
import { isOptionalEmail, setOptional } from "@/lib/email/preferences";

/**
 * Turns an optional email off or back on from the link in the email. Server Actions are POST-only
 * and Next.js checks the Origin header, so a link scanner opening the page changes nothing.
 */
export async function changeSubscription(formData: FormData): Promise<void> {
  const token = String(formData.get("token") ?? "");
  const kind = formData.get("tipo");
  const off = formData.get("accion") === "baja";
  if (!isOptionalEmail(kind)) redirect("/");
  const email = await setOptional(getDb(), token, kind, off, new Date());
  redirect(email ? `/baja/${token}?tipo=${kind}&hecho=${off ? "baja" : "alta"}` : "/");
}
