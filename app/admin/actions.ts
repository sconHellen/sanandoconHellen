"use server";

import { createHash } from "node:crypto";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import type { AuthenticationResponseJSON, RegistrationResponseJSON } from "@simplewebauthn/server";
import { hotmartEnvironment } from "@/config/plans";
import { getDb } from "@/db/client";
import { auditLog } from "@/db/schema";
import { adminEmails, beginLogin, beginRegistration, createEnrollLink, deletePasskey, enrollLinkUser, finishAddPasskey, finishEnrollment, finishLogin, revokeAdminSession } from "@/lib/admin/auth";
import { approveDevice, erasePerson, rejectDevice } from "@/lib/admin/ops";
import { ADMIN_COOKIE, clearAdminCookie, relyingParty, requireAdmin, setAdminCookie, setChallengeCookie, takeChallengeCookie } from "@/lib/admin/session";
import { deviceLabel } from "@/lib/auth/device-label";
import { welcomeHook } from "@/lib/auth/mail-server";
import { sendAccessLink } from "@/lib/auth/mailer";
import { sendEmail } from "@/lib/email/send";
import { adminEnrollEmail } from "@/lib/email/templates";
import { processStoredEvent } from "@/lib/hotmart/repo";
import { rateLimit } from "@/lib/rate-limit";
import { EMAIL } from "@/lib/signups/validate";
import { SITE_URL } from "@/lib/site";

// Server Actions: POST only, Origin checked by Next.js (CSRF). Every action re-checks the admin.

async function ipKey() {
  const ip = (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  return createHash("sha256").update(ip).digest("hex").slice(0, 32);
}
const label = async () => deviceLabel((await headers()).get("user-agent") ?? "");

// ------------------------------------------------------------ sign-in

export interface EnrollRequestState {
  status: "idle" | "sent" | "error";
  error?: string;
}

/** Same answer for every email: the form does not reveal who is an admin. */
export async function requestEnrollLink(_prev: EnrollRequestState, formData: FormData): Promise<EnrollRequestState> {
  const raw = formData.get("email");
  const email = typeof raw === "string" ? raw.trim().toLowerCase() : "";
  if (!email || email.length > 254 || !EMAIL.test(email)) return { status: "error", error: "Escribe un correo válido." };
  const limit = await rateLimit(`admin-enroll:ip:${await ipKey()}`, 3, 3600);
  if (!limit.allowed) return { status: "error", error: "Demasiados intentos. Prueba más tarde." };
  try {
    const link = await createEnrollLink(getDb(), email, new Date());
    if (link) {
      await sendEmail({ to: email, ...adminEnrollEmail({ url: `${SITE_URL}/admin/registrar?token=${encodeURIComponent(link.token)}` }) });
      console.info("[admin] enrol link sent");
    } else {
      // Server log only (the page answers the same): helps tell a missing ADMIN_EMAILS from an existing passkey.
      const allowed = adminEmails();
      console.warn(`[admin] enrol link not sent: ${allowed.has(email) ? "this admin already has a passkey" : `email not in ADMIN_EMAILS (${allowed.size} configured)`}`);
    }
  } catch (e) {
    // The driver's own message (e.g. "relation does not exist") is in `cause`; the endpoint id says which database.
    const cause = e instanceof Error && e.cause instanceof Error ? e.cause.message : "";
    let db = "unknown";
    try {
      db = new URL(process.env.DATABASE_URL ?? "").hostname.split(".")[0] ?? "unknown";
    } catch {}
    console.error(`[admin] enrol link failed (db=${db}): ${cause || (e instanceof Error ? e.message.split("\n")[0] : e)}`);
  }
  return { status: "sent" };
}

export async function startEnroll(token: string) {
  const db = getDb();
  const user = await enrollLinkUser(db, token, new Date());
  if (!user) return { ok: false as const };
  const { options, challengeKey } = await beginRegistration(db, relyingParty(), { id: user.userId, email: user.email, name: user.name }, new Date());
  await setChallengeCookie(challengeKey);
  return { ok: true as const, options };
}

export async function completeEnroll(token: string, response: RegistrationResponseJSON) {
  const limit = await rateLimit(`admin-webauthn:ip:${await ipKey()}`, 20, 600);
  if (!limit.allowed) return { ok: false as const };
  const r = await finishEnrollment(getDb(), relyingParty(), token, await takeChallengeCookie(), response, await label(), new Date());
  if (!r.ok || !r.sessionToken) return { ok: false as const };
  await setAdminCookie(r.sessionToken);
  return { ok: true as const };
}

export async function startLogin() {
  const { options, challengeKey } = await beginLogin(getDb(), relyingParty(), new Date());
  await setChallengeCookie(challengeKey);
  return options;
}

export async function completeLogin(response: AuthenticationResponseJSON) {
  const limit = await rateLimit(`admin-webauthn:ip:${await ipKey()}`, 20, 600);
  if (!limit.allowed) return { ok: false as const };
  const r = await finishLogin(getDb(), relyingParty(), await takeChallengeCookie(), response, new Date());
  if (!r.ok) return { ok: false as const };
  await setAdminCookie(r.sessionToken);
  return { ok: true as const };
}

export async function adminSignOut() {
  const token = (await cookies()).get(ADMIN_COOKIE)?.value;
  if (token) await revokeAdminSession(getDb(), token, new Date());
  await clearAdminCookie();
  redirect("/admin/entrar");
}

// ------------------------------------------------------------ passkeys

export async function startAddPasskey() {
  const admin = await requireAdmin();
  const { options, challengeKey } = await beginRegistration(getDb(), relyingParty(), { id: admin.userId, email: admin.email, name: admin.name }, new Date());
  await setChallengeCookie(challengeKey);
  return options;
}

export async function completeAddPasskey(response: RegistrationResponseJSON) {
  const admin = await requireAdmin();
  const r = await finishAddPasskey(getDb(), relyingParty(), admin.userId, await takeChallengeCookie(), response, await label(), new Date());
  revalidatePath("/admin/seguridad");
  return { ok: r.ok };
}

export async function removePasskey(formData: FormData) {
  const admin = await requireAdmin();
  await deletePasskey(getDb(), admin.userId, String(formData.get("id") ?? ""), new Date());
  revalidatePath("/admin/seguridad");
}

// ------------------------------------------------------------ members

export async function approveDeviceAction(formData: FormData) {
  const admin = await requireAdmin();
  const db = getDb();
  const now = new Date();
  const r = await approveDevice(db, admin.userId, String(formData.get("id") ?? ""), now);
  if (r) {
    // The person gets a fresh link to open from the approved device.
    await sendAccessLink(db, sendEmail, SITE_URL, r.userId, "login", now).catch((e) => console.error(`[admin] link after approval failed: ${e}`));
  }
  revalidatePath("/admin", "layout");
}

export async function rejectDeviceAction(formData: FormData) {
  const admin = await requireAdmin();
  await rejectDevice(getDb(), admin.userId, String(formData.get("id") ?? ""), new Date());
  revalidatePath("/admin", "layout");
}

export async function resendAccessLinkAction(formData: FormData) {
  const admin = await requireAdmin();
  const db = getDb();
  const userId = String(formData.get("id") ?? "");
  const sent = await sendAccessLink(db, sendEmail, SITE_URL, userId, "login", new Date()).catch(() => false);
  await db.insert(auditLog).values({ actorUserId: admin.userId, action: "admin_access_link_resent", subjectType: "user", subjectId: userId, metadata: { sent } });
  redirect(`/admin/personas/${userId}?enlace=${sent ? "enviado" : "error"}`);
}

export async function erasePersonAction(formData: FormData) {
  const admin = await requireAdmin();
  const db = getDb();
  const userId = String(formData.get("id") ?? "");
  const typed = String(formData.get("confirmacion") ?? "").trim().toLowerCase();
  const expected = String(formData.get("email") ?? "").trim().toLowerCase();
  if (!typed || typed !== expected) redirect(`/admin/personas/${userId}?borrado=confirmacion`);
  const ok = await erasePerson(db, admin.userId, userId, new Date());
  redirect(ok ? "/admin/personas?borrado=1" : `/admin/personas/${userId}?borrado=error`);
}

// ------------------------------------------------------------ Hotmart

export async function retryEventAction(formData: FormData) {
  const admin = await requireAdmin();
  const db = getDb();
  const id = String(formData.get("id") ?? "");
  const result = await processStoredEvent(db, id, hotmartEnvironment(), new Date(), welcomeHook);
  await db.insert(auditLog).values({ actorUserId: admin.userId, action: "admin_hotmart_retry", subjectType: "hotmart_event", subjectId: id, metadata: { result } });
  revalidatePath("/admin/hotmart");
}
