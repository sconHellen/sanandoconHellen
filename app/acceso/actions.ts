"use server";

import { createHash } from "node:crypto";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { getDb } from "@/db/client";
import { deviceLabel } from "@/lib/auth/device-label";
import { sendNewDeviceNotice } from "@/lib/auth/mailer";
import { acceptLegal, consumeAccessLink, findActiveUserByEmail, revokeDeviceWithLink, revokeSessionToken, signInDevice, userEntitlements } from "@/lib/auth/service";
import { clearSessionCookie, DEVICE_COOKIE, getMember, SESSION_COOKIE, setSessionCookies } from "@/lib/auth/session";
import { hasCustomOrder } from "@/lib/custom-meditation/service";
import { createLoginCode, redeemLoginCode } from "@/lib/auth/code";
import { loginCodeEmail } from "@/lib/email/templates";
import { ACCESS } from "@/config/access";
import { sendEmail } from "@/lib/email/send";
import { rateLimit } from "@/lib/rate-limit";
import { SITE_URL } from "@/lib/site";
import { EMAIL } from "@/lib/signups/validate";
import { revertEmailChange } from "@/lib/account/email-change";

// Server Actions are POST-only and Next.js checks Origin against Host (CSRF protection).

async function ipKey() {
  const ip = (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  return createHash("sha256").update(ip).digest("hex").slice(0, 32);
}

export interface SignInState {
  /** "code": the code was emailed, the form now asks for it. */
  status: "idle" | "error" | "code";
  email?: string;
  error?: string;
}

const readEmail = (formData: FormData) => {
  const raw = formData.get("email");
  return typeof raw === "string" ? raw.trim().toLowerCase() : "";
};

/** The account behind a purchase email, if it has a plan or a shop purchase. */
async function buyerByEmail(email: string, now: Date) {
  const db = getDb();
  const user = await findActiveUserByEmail(db, email);
  return user && ((await userEntitlements(db, user.id, now)).size > 0 || (await hasCustomOrder(db, user.id))) ? user : null;
}

/**
 * "Entrar", step 1 (owners' decision of 2026-12-10): the purchase email → a 6-digit code by
 * email, valid ACCESS.codeHours. Unknown emails are told so (a non-technical public needs to
 * know they typed another address).
 */
export async function requestLoginCode(_prev: SignInState, formData: FormData): Promise<SignInState> {
  const email = readEmail(formData);
  if (!email || email.length > 254 || !EMAIL.test(email)) return { status: "error", error: "Escribe un correo válido." };
  const [byIp, byEmail] = await Promise.all([rateLimit(`code:ip:${await ipKey()}`, 10, 600), rateLimit(`code:email:${email}`, 5, 3600)]);
  if (!byIp.allowed || !byEmail.allowed) return { status: "error", error: "Pediste varios códigos seguidos. Espera unos minutos y revisa tu correo (también spam)." };
  try {
    const now = new Date();
    const user = await buyerByEmail(email, now);
    if (!user) return { status: "error", error: "No encontramos una compra con ese correo. Escribe el mismo correo con el que pagaste en Hotmart." };
    const code = await createLoginCode(getDb(), user.id, now);
    await sendEmail({ to: user.email, ...loginCodeEmail({ name: user.name, code, hours: ACCESS.codeHours }) });
  } catch (e) {
    console.error(`[access] login code failed: ${e instanceof Error ? e.message : e}`);
    return { status: "error", error: "Algo salió mal. Inténtalo de nuevo en un momento." };
  }
  return { status: "code", email };
}

/** "Entrar", step 2: the emailed code signs this device in. */
export async function signInWithCode(_prev: SignInState, formData: FormData): Promise<SignInState> {
  const email = readEmail(formData);
  const code = String(formData.get("code") ?? "");
  const limit = await rateLimit(`code-use:ip:${await ipKey()}`, 20, 600);
  if (!limit.allowed) return { status: "code", email, error: "Hubo varios intentos seguidos. Espera unos minutos y vuelve a probar." };
  const db = getDb();
  const now = new Date();
  const user = email && EMAIL.test(email) ? await buyerByEmail(email, now) : null;
  if (!user) return { status: "error", error: "No encontramos una compra con ese correo. Escribe el mismo correo con el que pagaste en Hotmart." };
  const r = await redeemLoginCode(db, user.id, code, now);
  if (!r.ok) {
    return r.reason === "blocked"
      ? { status: "error", email, error: "Ese código ya no sirve (venció o se escribió mal varias veces). Pide uno nuevo." }
      : { status: "code", email, error: "El código no es correcto. Revisa el último correo que te enviamos." };
  }
  const label = deviceLabel((await headers()).get("user-agent") ?? "");
  const result = await signInDevice(db, { userId: user.id, deviceCookie: (await cookies()).get(DEVICE_COOKIE)?.value ?? null, label, now });
  await setSessionCookies(result.sessionToken, result.deviceId);
  if (result.kind === "new_device" && result.otherActiveDevices > 0) {
    try {
      await sendNewDeviceNotice(db, sendEmail, SITE_URL, user.id, result.deviceId, label, now);
    } catch (e) {
      console.error(`[access] new-device notice failed: ${e instanceof Error ? e.message : e}`);
    }
  }
  redirect("/miembros");
}

/** The emailed link (purchase emails): consumes it and signs this device in (auto-submitted). */
export async function confirmAccess(formData: FormData): Promise<void> {
  const token = String(formData.get("token") ?? "");
  const limit = await rateLimit(`confirm:ip:${await ipKey()}`, 20, 600);
  if (!limit.allowed) redirect("/acceso/enlace?motivo=limite");

  const db = getDb();
  const now = new Date();
  const link = await consumeAccessLink(db, token, now, ["welcome", "login", "device_change"]);
  if (!link.ok) redirect(`/acceso/enlace?motivo=${link.reason === "used" ? "usado" : link.reason === "expired" ? "vencido" : "invalido"}`);

  const jar = await cookies();
  const label = deviceLabel((await headers()).get("user-agent") ?? "");
  const result = await signInDevice(db, { userId: link.userId, deviceCookie: jar.get(DEVICE_COOKIE)?.value ?? null, label, now });
  await setSessionCookies(result.sessionToken, result.deviceId);
  if (result.kind === "new_device" && result.otherActiveDevices > 0) {
    try {
      await sendNewDeviceNotice(db, sendEmail, SITE_URL, link.userId, result.deviceId, label, now);
    } catch (e) {
      console.error(`[access] new-device notice failed: ${e instanceof Error ? e.message : e}`);
    }
  }
  redirect("/miembros");
}

export interface TermsState {
  error?: string;
}

/** First entry / new legal version: all three boxes must be ticked (none are pre-ticked). */
export async function acceptTerms(_prev: TermsState, formData: FormData): Promise<TermsState> {
  const member = await getMember();
  if (!member) redirect("/acceso/entrar");
  if (!member.pendingLegal.every((k) => formData.get(k) === "on")) return { error: "Para continuar necesitas marcar cada casilla." };
  await acceptLegal(getDb(), member.userId, member.deviceId, member.pendingLegal, new Date());
  redirect("/miembros");
}

export interface RevokeState {
  status: "idle" | "done" | "error";
}

/** "No fui yo" from the new-device email. */
export async function revokeDevice(_prev: RevokeState, formData: FormData): Promise<RevokeState> {
  const limit = await rateLimit(`revoke:ip:${await ipKey()}`, 10, 600);
  if (!limit.allowed) return { status: "error" };
  const result = await revokeDeviceWithLink(getDb(), String(formData.get("token") ?? ""), new Date());
  return { status: result.ok ? "done" : "error" };
}

/** "No fui yo" from the email-changed notice: the account goes back to the old address. */
export async function revertEmail(_prev: RevokeState, formData: FormData): Promise<RevokeState> {
  const limit = await rateLimit(`revert-email:ip:${await ipKey()}`, 10, 600);
  if (!limit.allowed) return { status: "error" };
  const result = await revertEmailChange(getDb(), String(formData.get("token") ?? ""), new Date());
  return { status: result.ok ? "done" : "error" };
}

export async function signOut(): Promise<void> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (token) await revokeSessionToken(getDb(), token, new Date());
  await clearSessionCookie();
  // Back to the public home page (owners, 2026-12-11), not to the sign-in form.
  redirect("/");
}
