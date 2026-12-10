/**
 * Admin panel authentication (brief §12: only Hellen and Keyron, with passkey).
 *
 * - Who: emails listed in ADMIN_EMAILS (Vercel variable). Removing an email there locks that
 *   person out on their next request, whatever passkeys exist.
 * - First passkey: an emailed single-use link (15 min) opens the enrolment page. A link is only
 *   sent while the person has NO passkey, so a stolen mailbox cannot add a device later.
 * - More devices: added from inside the panel. Lost device: the other admin deletes that
 *   person's passkeys, which re-enables the email enrolment.
 * - TEMPORARY exception (owner's request, 2026-12-10): emails listed in ADMIN_LINK_LOGIN_EMAILS
 *   (and in ADMIN_EMAILS) may also sign in with an emailed single-use link (15 min), without a
 *   passkey. Weaker: whoever controls that mailbox can enter. Empty the variable to turn it off.
 * - Sessions: 12 hours, separate from the members' session.
 * Verification of WebAuthn responses is done by @simplewebauthn/server (see DEPENDENCIES.md).
 */
import { and, count, eq, gt, isNull, lt, sql } from "drizzle-orm";
import {
  generateAuthenticationOptions,
  generateRegistrationOptions,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
  type AuthenticationResponseJSON,
  type RegistrationResponseJSON,
} from "@simplewebauthn/server";
import * as schema from "../../db/schema.ts";
import type { Db } from "../../db/types.ts";
import { generateToken, hashToken } from "../auth/tokens.ts";
import { consumeAccessLink, createAccessLink } from "../auth/service.ts";

const { adminPasskeys, adminSessions, auditLog, users, webauthnChallenges, accessTokens } = schema;

export const ADMIN_SESSION_HOURS = 12;
const CHALLENGE_MINUTES = 5;

export interface RelyingParty {
  /** e.g. "www.sanandoconhellen.com" or "localhost". */
  id: string;
  /** e.g. "https://www.sanandoconhellen.com". */
  origin: string;
}

export function relyingPartyFrom(siteUrl: string): RelyingParty {
  const u = new URL(siteUrl);
  return { id: u.hostname, origin: u.origin };
}

export function adminEmails(env: Record<string, string | undefined> = process.env): Set<string> {
  return new Set((env.ADMIN_EMAILS ?? "").split(/[,\s]+/).map((e) => e.trim().toLowerCase()).filter(Boolean));
}

/** Admins allowed to sign in with an emailed link instead of a passkey (temporary; see above). */
export function linkLoginEmails(env: Record<string, string | undefined> = process.env): Set<string> {
  const admins = adminEmails(env);
  return new Set([...adminEmails({ ADMIN_EMAILS: env.ADMIN_LINK_LOGIN_EMAILS })].filter((e) => admins.has(e)));
}

const b64u = {
  enc: (b: Uint8Array) => Buffer.from(b).toString("base64url"),
  dec: (s: string) => new Uint8Array(Buffer.from(s, "base64url")),
};

async function audit(db: Db, actorUserId: string | null, action: string, subjectId?: string, metadata?: Record<string, unknown>) {
  await db.insert(auditLog).values({ actorUserId, action, subjectType: "admin", subjectId: subjectId ?? null, metadata: metadata ?? null });
}

/** Creates the user row for an allow-listed email if needed and flags it as admin. */
async function ensureAdminUser(db: Db, email: string): Promise<string> {
  const normalized = email.trim().toLowerCase();
  const found = await db.select({ id: users.id }).from(users).where(sql`lower(${users.email}) = ${normalized}`).limit(1);
  if (found[0]) {
    await db.update(users).set({ isAdmin: true }).where(eq(users.id, found[0].id));
    return found[0].id;
  }
  const [row] = await db.insert(users).values({ email: normalized, isAdmin: true }).returning({ id: users.id });
  return row!.id;
}

export async function passkeyCount(db: Db, userId: string): Promise<number> {
  return (await db.select({ n: count() }).from(adminPasskeys).where(eq(adminPasskeys.userId, userId)))[0]?.n ?? 0;
}

/**
 * Returns an enrolment token for an allow-listed email without passkeys, else null.
 * The caller emails it and answers the same thing either way.
 */
export async function createEnrollLink(db: Db, email: string, now: Date, allow = adminEmails()): Promise<{ token: string; userId: string } | null> {
  const normalized = email.trim().toLowerCase();
  if (!allow.has(normalized)) return null;
  const userId = await ensureAdminUser(db, normalized);
  if ((await passkeyCount(db, userId)) > 0) return null;
  const token = await createAccessLink(db, userId, "admin_enroll", now);
  await audit(db, userId, "admin_enroll_link_sent", userId);
  return { token, userId };
}

/** Peeks an enrolment link (no consumption) → user it belongs to, if still usable. */
export async function enrollLinkUser(db: Db, token: string, now: Date) {
  if (!token || token.length > 200) return null;
  const rows = await db
    .select({ userId: accessTokens.userId, email: users.email, name: users.name })
    .from(accessTokens)
    .innerJoin(users, eq(users.id, accessTokens.userId))
    .where(and(eq(accessTokens.tokenHash, hashToken(token)), eq(accessTokens.purpose, "admin_enroll"), isNull(accessTokens.usedAt), gt(accessTokens.expiresAt, now)))
    .limit(1);
  return rows[0] ?? null;
}

// ------------------------------------------------------------ email link sign-in (temporary)

/** Sign-in link for an email allowed to skip the passkey, else null (the caller answers the same). */
export async function createAdminLoginLink(db: Db, email: string, now: Date, allow = linkLoginEmails()): Promise<string | null> {
  const normalized = email.trim().toLowerCase();
  if (!allow.has(normalized)) return null;
  const userId = await ensureAdminUser(db, normalized);
  const token = await createAccessLink(db, userId, "admin_login", now);
  await audit(db, userId, "admin_login_link_sent", userId);
  return token;
}

/** Peeks a sign-in link (no consumption): still usable and its email still allowed. */
export async function adminLoginLinkUser(db: Db, token: string, now: Date, allow = linkLoginEmails()) {
  if (!token || token.length > 200) return null;
  const [row] = await db
    .select({ userId: accessTokens.userId, email: users.email })
    .from(accessTokens)
    .innerJoin(users, eq(users.id, accessTokens.userId))
    .where(and(eq(accessTokens.tokenHash, hashToken(token)), eq(accessTokens.purpose, "admin_login"), isNull(accessTokens.usedAt), gt(accessTokens.expiresAt, now), isNull(users.deletedAt)))
    .limit(1);
  return row && allow.has(row.email.toLowerCase()) ? row : null;
}

/** Spends the link (once) and opens a 12-hour admin session. */
export async function finishLinkLogin(db: Db, token: string, now: Date, allow = linkLoginEmails()): Promise<{ ok: true; sessionToken: string; userId: string } | { ok: false }> {
  const user = await adminLoginLinkUser(db, token, now, allow);
  if (!user) return { ok: false };
  const consumed = await consumeAccessLink(db, token, now, ["admin_login"]);
  if (!consumed.ok) return { ok: false };
  const sessionToken = await createAdminSession(db, user.userId, now);
  await audit(db, user.userId, "admin_login", undefined, { via: "email_link" });
  return { ok: true, sessionToken, userId: user.userId };
}

// ------------------------------------------------------------ challenges

async function saveChallenge(db: Db, challenge: string, purpose: "register" | "login", userId: string | null, now: Date): Promise<string> {
  await db.delete(webauthnChallenges).where(lt(webauthnChallenges.expiresAt, now));
  const key = generateToken();
  await db.insert(webauthnChallenges).values({ keyHash: hashToken(key), challenge, purpose, userId, expiresAt: new Date(now.getTime() + CHALLENGE_MINUTES * 60_000) });
  return key;
}

/** Single use: the row is deleted when read. */
async function takeChallenge(db: Db, key: string | null | undefined, purpose: "register" | "login", now: Date) {
  if (!key || key.length > 200) return null;
  const [row] = await db.delete(webauthnChallenges).where(eq(webauthnChallenges.keyHash, hashToken(key))).returning();
  if (!row || row.purpose !== purpose || row.expiresAt <= now) return null;
  return row;
}

// ------------------------------------------------------------ registration

export async function beginRegistration(db: Db, rp: RelyingParty, user: { id: string; email: string; name: string | null }, now: Date) {
  const existing = await db.select({ id: adminPasskeys.credentialId, transports: adminPasskeys.transports }).from(adminPasskeys).where(eq(adminPasskeys.userId, user.id));
  const options = await generateRegistrationOptions({
    rpName: "Sanando con Hellen · Administración",
    rpID: rp.id,
    userName: user.email,
    userDisplayName: user.name ?? user.email,
    userID: new TextEncoder().encode(user.id),
    attestationType: "none",
    excludeCredentials: existing.map((c) => ({ id: c.id, transports: c.transports ?? undefined })),
    authenticatorSelection: { residentKey: "required", userVerification: "required" },
  });
  const challengeKey = await saveChallenge(db, options.challenge, "register", user.id, now);
  return { options, challengeKey };
}

export type RegisterResult = { ok: true; passkeyId: string } | { ok: false; reason: "challenge" | "verification" | "link" };

async function verifyAndStore(db: Db, rp: RelyingParty, userId: string, challenge: string, response: RegistrationResponseJSON, label: string) {
  let verification;
  try {
    verification = await verifyRegistrationResponse({ response, expectedChallenge: challenge, expectedOrigin: rp.origin, expectedRPID: rp.id, requireUserVerification: true });
  } catch {
    return null;
  }
  if (!verification.verified) return null;
  const c = verification.registrationInfo.credential;
  const [row] = await db
    .insert(adminPasskeys)
    .values({ userId, credentialId: c.id, publicKey: b64u.enc(c.publicKey), counter: c.counter, transports: c.transports ?? null, label: label.slice(0, 80) })
    .returning({ id: adminPasskeys.id });
  return row!.id;
}

/** First passkey through the emailed link: consumes the link only when the passkey is valid. */
export async function finishEnrollment(db: Db, rp: RelyingParty, token: string, challengeKey: string | undefined, response: RegistrationResponseJSON, label: string, now: Date, allow = adminEmails()): Promise<RegisterResult & { sessionToken?: string }> {
  const link = await enrollLinkUser(db, token, now);
  if (!link || !allow.has(link.email.toLowerCase())) return { ok: false, reason: "link" };
  const ch = await takeChallenge(db, challengeKey, "register", now);
  if (!ch || ch.userId !== link.userId) return { ok: false, reason: "challenge" };
  const passkeyId = await verifyAndStore(db, rp, link.userId, ch.challenge, response, label);
  if (!passkeyId) return { ok: false, reason: "verification" };
  const consumed = await consumeAccessLink(db, token, now, ["admin_enroll"]);
  if (!consumed.ok) {
    await db.delete(adminPasskeys).where(eq(adminPasskeys.id, passkeyId));
    return { ok: false, reason: "link" };
  }
  await audit(db, link.userId, "admin_passkey_added", passkeyId, { label, via: "email_link" });
  const sessionToken = await createAdminSession(db, link.userId, now);
  return { ok: true, passkeyId, sessionToken };
}

/** Another passkey, from inside the panel (signed-in admin). */
export async function finishAddPasskey(db: Db, rp: RelyingParty, userId: string, challengeKey: string | undefined, response: RegistrationResponseJSON, label: string, now: Date): Promise<RegisterResult> {
  const ch = await takeChallenge(db, challengeKey, "register", now);
  if (!ch || ch.userId !== userId) return { ok: false, reason: "challenge" };
  const passkeyId = await verifyAndStore(db, rp, userId, ch.challenge, response, label);
  if (!passkeyId) return { ok: false, reason: "verification" };
  await audit(db, userId, "admin_passkey_added", passkeyId, { label, via: "panel" });
  return { ok: true, passkeyId };
}

// ------------------------------------------------------------ login

export async function beginLogin(db: Db, rp: RelyingParty, now: Date) {
  // Discoverable credentials: the device offers its passkey, no email to type.
  const options = await generateAuthenticationOptions({ rpID: rp.id, userVerification: "required" });
  const challengeKey = await saveChallenge(db, options.challenge, "login", null, now);
  return { options, challengeKey };
}

export async function finishLogin(db: Db, rp: RelyingParty, challengeKey: string | undefined, response: AuthenticationResponseJSON, now: Date, allow = adminEmails()): Promise<{ ok: true; sessionToken: string; userId: string } | { ok: false }> {
  const ch = await takeChallenge(db, challengeKey, "login", now);
  if (!ch) return { ok: false };
  const [pk] = await db
    .select({ id: adminPasskeys.id, userId: adminPasskeys.userId, credentialId: adminPasskeys.credentialId, publicKey: adminPasskeys.publicKey, counter: adminPasskeys.counter, transports: adminPasskeys.transports, email: users.email, deletedAt: users.deletedAt })
    .from(adminPasskeys)
    .innerJoin(users, eq(users.id, adminPasskeys.userId))
    .where(eq(adminPasskeys.credentialId, String(response?.id ?? "")))
    .limit(1);
  if (!pk || pk.deletedAt || !allow.has(pk.email.toLowerCase())) {
    await audit(db, pk?.userId ?? null, "admin_login_refused", pk?.id, { reason: pk ? "not_allowed" : "unknown_passkey" });
    return { ok: false };
  }
  let verification;
  try {
    verification = await verifyAuthenticationResponse({
      response,
      expectedChallenge: ch.challenge,
      expectedOrigin: rp.origin,
      expectedRPID: rp.id,
      requireUserVerification: true,
      credential: { id: pk.credentialId, publicKey: b64u.dec(pk.publicKey), counter: pk.counter, transports: pk.transports ?? undefined },
    });
  } catch {
    verification = null;
  }
  if (!verification?.verified) {
    await audit(db, pk.userId, "admin_login_refused", pk.id, { reason: "verification" });
    return { ok: false };
  }
  await db.update(adminPasskeys).set({ counter: verification.authenticationInfo.newCounter, lastUsedAt: now }).where(eq(adminPasskeys.id, pk.id));
  const sessionToken = await createAdminSession(db, pk.userId, now);
  await audit(db, pk.userId, "admin_login", pk.id);
  return { ok: true, sessionToken, userId: pk.userId };
}

// ------------------------------------------------------------ sessions

async function createAdminSession(db: Db, userId: string, now: Date): Promise<string> {
  const token = generateToken();
  await db.insert(adminSessions).values({ userId, tokenHash: hashToken(token), expiresAt: new Date(now.getTime() + ADMIN_SESSION_HOURS * 3600_000) });
  return token;
}

export interface AdminSession {
  sessionId: string;
  userId: string;
  email: string;
  name: string | null;
}

/** Valid while unexpired, not revoked, the account exists and the email is still allow-listed. */
export async function validateAdminSession(db: Db, token: string | null | undefined, now: Date, allow = adminEmails()): Promise<AdminSession | null> {
  if (!token || token.length > 200) return null;
  const [row] = await db
    .select({ sessionId: adminSessions.id, userId: adminSessions.userId, email: users.email, name: users.name })
    .from(adminSessions)
    .innerJoin(users, eq(users.id, adminSessions.userId))
    .where(and(eq(adminSessions.tokenHash, hashToken(token)), isNull(adminSessions.revokedAt), gt(adminSessions.expiresAt, now), isNull(users.deletedAt)))
    .limit(1);
  if (!row || !allow.has(row.email.toLowerCase())) return null;
  return row;
}

export async function revokeAdminSession(db: Db, token: string, now: Date) {
  await db.update(adminSessions).set({ revokedAt: now }).where(eq(adminSessions.tokenHash, hashToken(token)));
}

/** Deletes a passkey. Deleting someone's passkey also signs them out of the panel. */
export async function deletePasskey(db: Db, actorUserId: string, passkeyId: string, now: Date): Promise<boolean> {
  const [gone] = await db.delete(adminPasskeys).where(eq(adminPasskeys.id, passkeyId)).returning({ userId: adminPasskeys.userId, label: adminPasskeys.label });
  if (!gone) return false;
  if (gone.userId !== actorUserId) {
    await db.update(adminSessions).set({ revokedAt: now }).where(and(eq(adminSessions.userId, gone.userId), isNull(adminSessions.revokedAt)));
  }
  await audit(db, actorUserId, "admin_passkey_deleted", passkeyId, { owner: gone.userId, label: gone.label });
  return true;
}
