"use server";

import { createHash, randomBytes } from "node:crypto";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import type { AuthenticationResponseJSON, RegistrationResponseJSON } from "@simplewebauthn/server";
import { CUSTOM_MEDITATION } from "@/config/custom-meditation";
import { hotmartEnvironment } from "@/config/plans";
import { getDb } from "@/db/client";
import { auditLog } from "@/db/schema";
import { adminEmails, beginLogin, createAdminLoginLink, finishLinkLogin, beginRegistration, createEnrollLink, deletePasskey, enrollLinkUser, finishAddPasskey, finishEnrollment, finishLogin, revokeAdminSession } from "@/lib/admin/auth";
import { approveDevice, customMediaKeys, storedFilesOf, endSubscriptionNow, erasePerson, grantCourtesy, rejectDevice, revokeCourtesy, setAccountSuspended, setOwnName } from "@/lib/admin/ops";
import { ADMIN_COOKIE, clearAdminCookie, relyingParty, requireAdmin, setAdminCookie, setChallengeCookie, takeChallengeCookie } from "@/lib/admin/session";
import { deviceLabel } from "@/lib/auth/device-label";
import { welcomeHook } from "@/lib/auth/mail-server";
import { sendAccessLink, sendCustomReady } from "@/lib/auth/mailer";
import { unpackPackage } from "@/lib/custom-meditation/package";
import { customById, deliver, packageKeys, uploadKey } from "@/lib/custom-meditation/service";
import { uploadExtension } from "@/lib/custom-meditation/validate";
import { deleteMedia, mediaExists, putMedia, readMedia, uploadTarget } from "@/lib/media/storage";
import { sendEmail } from "@/lib/email/send";
import { adminEnrollEmail, adminLoginEmail } from "@/lib/email/templates";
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

/**
 * TEMPORARY: sign-in link without passkey, only for ADMIN_LINK_LOGIN_EMAILS. Same answer for
 * every email, so the form does not reveal who may use it.
 */
export async function requestAdminLoginLink(_prev: EnrollRequestState, formData: FormData): Promise<EnrollRequestState> {
  const raw = formData.get("email");
  const email = typeof raw === "string" ? raw.trim().toLowerCase() : "";
  if (!email || email.length > 254 || !EMAIL.test(email)) return { status: "error", error: "Escribe un correo válido." };
  const byIp = await rateLimit(`admin-link:ip:${await ipKey()}`, 5, 3600);
  const byEmail = await rateLimit(`admin-link:email:${createHash("sha256").update(email).digest("hex").slice(0, 32)}`, 5, 3600);
  if (!byIp.allowed || !byEmail.allowed) return { status: "error", error: "Demasiados intentos. Prueba más tarde." };
  try {
    const token = await createAdminLoginLink(getDb(), email, new Date());
    if (token) await sendEmail({ to: email, ...adminLoginEmail({ url: `${SITE_URL}/admin/entrar/enlace?token=${encodeURIComponent(token)}` }) });
    else console.warn("[admin] sign-in link not sent: email not in ADMIN_LINK_LOGIN_EMAILS");
  } catch (e) {
    console.error(`[admin] sign-in link failed: ${e instanceof Error ? e.message.split("\n")[0] : e}`);
  }
  return { status: "sent" };
}

/** The button on /admin/entrar/enlace (a click, so mail scanners that open links do not spend it). */
export async function confirmAdminLoginLink(formData: FormData) {
  const limit = await rateLimit(`admin-link-use:ip:${await ipKey()}`, 20, 600);
  const token = String(formData.get("token") ?? "");
  const r = limit.allowed ? await finishLinkLogin(getDb(), token, new Date()) : { ok: false as const };
  if (!r.ok) redirect(`/admin/entrar/enlace?token=${encodeURIComponent(token.slice(0, 200))}`);
  await setAdminCookie(r.sessionToken);
  redirect("/admin");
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
  const keys = await customMediaKeys(db, userId);
  const ok = await erasePerson(db, admin.userId, userId, new Date());
  if (ok) {
    for (const key of keys) {
      if (!(await deleteMedia(key).catch(() => false))) console.error(`[admin] erase: could not delete ${key}; delete it in Cloudflare R2`);
    }
  }
  redirect(ok ? "/admin/personas?borrado=1" : `/admin/personas/${userId}?borrado=error`);
}

/** Desactivar / Activar: blocks or restores sign-in without touching plans or payments. */
export async function setSuspendedAction(formData: FormData) {
  const admin = await requireAdmin();
  const userId = String(formData.get("id") ?? "");
  const suspend = formData.get("suspend") === "1";
  const ok = await setAccountSuspended(getDb(), admin.userId, userId, suspend, String(formData.get("nota") ?? ""), new Date());
  revalidatePath("/admin", "layout");
  redirect(`/admin/personas/${userId}?cuenta=${ok ? (suspend ? "desactivada" : "activada") : "error"}`);
}

/** Cancelar plan: ends access to a plan now (the charges are cancelled in Hotmart). */
export async function endSubscriptionAction(formData: FormData) {
  const admin = await requireAdmin();
  const back = String(formData.get("persona") ?? "");
  if (formData.get("confirmar") !== "on") redirect(`/admin/personas/${back}?plan=confirmacion`);
  const userId = await endSubscriptionNow(getDb(), admin.userId, String(formData.get("id") ?? ""), String(formData.get("nota") ?? ""), new Date());
  revalidatePath("/admin", "layout");
  redirect(`/admin/personas/${userId ?? back}?plan=${userId ? "cancelado" : "error"}`);
}

/** The admin's own name, shown in the menu instead of the email. */
export async function setOwnNameAction(formData: FormData) {
  const admin = await requireAdmin();
  const db = getDb();
  await setOwnName(db, admin.userId, String(formData.get("name") ?? ""));
  await db.insert(auditLog).values({ actorUserId: admin.userId, action: "admin_name_changed", subjectType: "user", subjectId: admin.userId });
  revalidatePath("/admin", "layout");
  redirect("/admin/seguridad?nombre=1");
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

// ------------------------------------------------------------ courtesy access

export interface CourtesyState {
  status: "idle" | "done" | "error";
  message?: string;
  userId?: string;
}

/** Gives Basic or Premium for N days without Hotmart; optionally emails the access link. */
export async function grantCourtesyAction(_prev: CourtesyState, formData: FormData): Promise<CourtesyState> {
  const admin = await requireAdmin();
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const name = String(formData.get("name") ?? "").trim().slice(0, 80);
  const tier = formData.get("tier") === "premium" ? "premium" : "basic";
  const days = Number.parseInt(String(formData.get("days") ?? ""), 10);
  if (!email || email.length > 254 || !EMAIL.test(email)) return { status: "error", message: "Escribe un correo válido." };
  if (!Number.isFinite(days) || days < 1 || days > 366) return { status: "error", message: "Elige entre 1 y 366 días." };
  const db = getDb();
  const now = new Date();
  try {
    const r = await grantCourtesy(db, admin.userId, { email, name, tier, days }, now);
    let sent = false;
    if (formData.get("send") === "on") {
      sent = await sendAccessLink(db, sendEmail, SITE_URL, r.userId, r.activated ? "welcome" : "login", now).catch(() => false);
    }
    revalidatePath("/admin", "layout");
    return { status: "done", userId: r.userId, message: `Listo: ${tier === "premium" ? "Premium" : "Bienestar"} por ${days} días para ${email}.${sent ? " Le enviamos su enlace de acceso." : ""}` };
  } catch (e) {
    console.error(`[admin] courtesy failed: ${e instanceof Error ? e.message : e}`);
    return { status: "error", message: "No se pudo dar el acceso (¿la cuenta fue borrada?)." };
  }
}

export async function revokeCourtesyAction(formData: FormData) {
  const admin = await requireAdmin();
  const userId = await revokeCourtesy(getDb(), admin.userId, String(formData.get("id") ?? ""), new Date());
  revalidatePath("/admin", "layout");
  if (userId) redirect(`/admin/personas/${userId}`);
}

// ------------------------------------------------------------ personalised meditation

/** Email the person gave in Hellen's form (older requests have none). */
const formEmailOf = (answers: unknown) => {
  const v = answers && typeof answers === "object" ? (answers as Record<string, unknown>).correo : null;
  return typeof v === "string" && EMAIL.test(v) ? v : null;
};

export type UploadTicket = { ok: true; url: string; key: string; contentType: string } | { ok: false; error: string };

/** Step 1 of a delivery: checks the file and returns where the browser uploads it. */
export async function prepareCustomUpload(id: string, fileName: string, size: number): Promise<UploadTicket> {
  await requireAdmin();
  const row = await customById(getDb(), id);
  if (!row) return { ok: false, error: "No encontramos este pedido." };
  if (!row.payOk) return { ok: false, error: "El pago ya no está aprobado; no se puede entregar." };
  const ext = uploadExtension(fileName);
  if (!ext) return { ok: false, error: "Sube el paquete .zip de la meditación, o solo el audio en MP3, M4A, MP4 o WAV." };
  if (!Number.isFinite(size) || size <= 0 || size > CUSTOM_MEDITATION.maxUploadBytes) {
    return { ok: false, error: `El archivo debe pesar menos de ${Math.round(CUSTOM_MEDITATION.maxUploadBytes / 1048576)} MB.` };
  }
  const key = uploadKey(id, ext, randomBytes(8).toString("hex"));
  const url = uploadTarget(key);
  if (!url) return { ok: false, error: "El almacenamiento no está configurado. Avísale a Keyron." };
  return { ok: true, url, key, contentType: CUSTOM_MEDITATION.uploadTypes[ext]! };
}

/** Step 2: the file is in storage → mark delivered and email the person. */
export async function confirmCustomDelivery(id: string, key: string): Promise<{ ok: boolean; error?: string }> {
  const admin = await requireAdmin();
  const db = getDb();
  if (!key.startsWith(`personalizadas/${id}/`) || !(await mediaExists(key))) return { ok: false, error: "El archivo no terminó de subirse. Inténtalo de nuevo." };
  const row = await customById(db, id);
  if (!row) return { ok: false, error: "No encontramos este pedido." };
  const now = new Date();
  const previous = storedFilesOf(row.brief.mediaKey, row.brief.player);

  let mediaKey = key;
  let player = null;
  if (key.endsWith(".zip")) {
    // Hellen's package: voice, music and scene stored next to each other; the zip is not kept.
    const zip = await readMedia(key);
    if (!zip) return { ok: false, error: "El archivo no terminó de subirse. Inténtalo de nuevo." };
    const pkg = unpackPackage(zip);
    await deleteMedia(key).catch(() => false);
    if (!pkg.ok) return { ok: false, error: pkg.error };
    const keys = packageKeys(id, randomBytes(8).toString("hex"));
    const stored = await Promise.all([
      putMedia(keys.voice, pkg.voice.body, "video/mp4"),
      pkg.music ? putMedia(keys.music, pkg.music.body, "video/mp4") : true,
      putMedia(keys.scene, Buffer.from(pkg.scene, "utf8"), "text/html; charset=utf-8"),
    ]);
    if (stored.includes(false)) return { ok: false, error: "No se pudieron guardar los archivos del paquete. Inténtalo de nuevo." };
    mediaKey = keys.voice;
    player = pkg.player;
  }
  if (!(await deliver(db, id, mediaKey, admin.userId, now, player))) return { ok: false, error: "No se pudo guardar la entrega." };
  // A replacement leaves no old files behind.
  for (const old of previous) if (old !== mediaKey) await deleteMedia(old).catch(() => false);
  // A replacement of an already delivered file does not email again.
  if (!row.brief.deliveredAt) {
    await sendCustomReady(db, sendEmail, SITE_URL, row.brief.userId, formEmailOf(row.brief.answers)).catch((e) => console.error(`[custom] ready email failed: ${e instanceof Error ? e.message : e}`));
  }
  revalidatePath("/admin/personalizadas", "layout");
  return { ok: true };
}
