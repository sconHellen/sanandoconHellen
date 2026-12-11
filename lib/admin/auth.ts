/**
 * Admin panel sign-in (owners' decision of 2026-12-11, replaces passkeys): only an email field.
 *
 * - Who: emails listed in ADMIN_EMAILS (Vercel variable). Removing an email there locks that
 *   person out on their next request.
 * - How: the allow-listed email gets a 6-digit code, valid ADMIN_CODE_HOURS and once; a new
 *   code cancels the previous ones; ADMIN_CODE_MAX_ATTEMPTS wrong codes block the open code.
 *   Only a hash of (user, code) is stored. The page answers the same for any email.
 * - Session: ADMIN_SESSION_DAYS on that device, separate from the members' session; every open
 *   session is listed in «Seguridad» and can be closed there.
 * Security now rests on the admins' mailboxes: keep two-step verification on them.
 */
import { randomInt } from "node:crypto";
import { and, desc, eq, gt, isNull, lt, sql } from "drizzle-orm";
import * as schema from "../../db/schema.ts";
import type { Db } from "../../db/types.ts";
import { generateToken, hashToken } from "../auth/tokens.ts";

const { adminSessions, auditLog, users, accessTokens } = schema;

export const ADMIN_CODE_HOURS = 12;
export const ADMIN_CODE_MAX_ATTEMPTS = 5;
export const ADMIN_SESSION_DAYS = 7;
const CODE_DIGITS = 6;

export function adminEmails(env: Record<string, string | undefined> = process.env): Set<string> {
  return new Set((env.ADMIN_EMAILS ?? "").split(/[,\s]+/).map((e) => e.trim().toLowerCase()).filter(Boolean));
}

async function audit(db: Db, actorUserId: string | null, action: string, subjectId?: string, metadata?: Record<string, unknown>) {
  await db.insert(auditLog).values({ actorUserId, action, subjectType: "admin", subjectId: subjectId ?? null, metadata: metadata ?? null });
}

/** Creates the user row for an allow-listed email if needed and flags it as admin. */
async function ensureAdminUser(db: Db, email: string): Promise<string> {
  const found = await db.select({ id: users.id }).from(users).where(sql`lower(${users.email}) = ${email}`).limit(1);
  if (found[0]) {
    await db.update(users).set({ isAdmin: true }).where(eq(users.id, found[0].id));
    return found[0].id;
  }
  const [row] = await db.insert(users).values({ email, isAdmin: true }).returning({ id: users.id });
  return row!.id;
}

const codeHash = (userId: string, code: string) => hashToken(`admin_code:${userId}:${code}`);
const openCodes = (userId: string, now: Date) =>
  and(eq(accessTokens.userId, userId), eq(accessTokens.purpose, "admin_login"), isNull(accessTokens.usedAt), gt(accessTokens.expiresAt, now), lt(accessTokens.attempts, ADMIN_CODE_MAX_ATTEMPTS));

/** A new code for an allow-listed email (earlier ones stop working), else null. */
export async function createAdminCode(db: Db, rawEmail: string, now: Date, allow = adminEmails()): Promise<{ code: string; email: string } | null> {
  const email = rawEmail.trim().toLowerCase();
  if (!allow.has(email)) return null;
  const userId = await ensureAdminUser(db, email);
  await db.update(accessTokens).set({ expiresAt: now }).where(openCodes(userId, now));
  for (let i = 0; i < 5; i++) {
    const code = String(randomInt(0, 10 ** CODE_DIGITS)).padStart(CODE_DIGITS, "0");
    const rows = await db
      .insert(accessTokens)
      .values({ userId, tokenHash: codeHash(userId, code), purpose: "admin_login", expiresAt: new Date(now.getTime() + ADMIN_CODE_HOURS * 3600_000) })
      .onConflictDoNothing()
      .returning({ id: accessTokens.id });
    if (rows.length) {
      await audit(db, userId, "admin_code_sent", userId);
      return { code, email };
    }
  }
  throw new Error("could not create a unique admin code");
}

export type AdminCodeResult = { ok: true; sessionToken: string; userId: string } | { ok: false; reason: "wrong" | "blocked" };

/** Spends the right code (once) and opens a session; a wrong one counts against the open code. */
export async function signInWithAdminCode(db: Db, rawEmail: string, rawCode: string, now: Date, allow = adminEmails()): Promise<AdminCodeResult> {
  const email = rawEmail.trim().toLowerCase();
  if (!allow.has(email)) return { ok: false, reason: "wrong" };
  const [user] = await db.select({ id: users.id }).from(users).where(and(sql`lower(${users.email}) = ${email}`, isNull(users.deletedAt))).limit(1);
  if (!user) return { ok: false, reason: "wrong" };
  const code = rawCode.replace(/\D/g, "");
  if (code.length === CODE_DIGITS) {
    const used = await db
      .update(accessTokens)
      .set({ usedAt: now })
      .where(and(openCodes(user.id, now), eq(accessTokens.tokenHash, codeHash(user.id, code))))
      .returning({ id: accessTokens.id });
    if (used.length) {
      const sessionToken = await createAdminSession(db, user.id, now);
      await audit(db, user.id, "admin_login", undefined, { via: "email_code" });
      return { ok: true, sessionToken, userId: user.id };
    }
  }
  const left = await db
    .update(accessTokens)
    .set({ attempts: sql`${accessTokens.attempts} + 1` })
    .where(openCodes(user.id, now))
    .returning({ attempts: accessTokens.attempts });
  await audit(db, user.id, "admin_code_wrong", user.id);
  return { ok: false, reason: left.some((r) => r.attempts < ADMIN_CODE_MAX_ATTEMPTS) ? "wrong" : "blocked" };
}

// ------------------------------------------------------------ sessions

async function createAdminSession(db: Db, userId: string, now: Date): Promise<string> {
  const token = generateToken();
  await db.insert(adminSessions).values({ userId, tokenHash: hashToken(token), expiresAt: new Date(now.getTime() + ADMIN_SESSION_DAYS * 86_400_000) });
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

/** Open admin sessions (for «Seguridad»), newest first. */
export async function openAdminSessions(db: Db, now: Date) {
  return db
    .select({ id: adminSessions.id, email: users.email, createdAt: adminSessions.createdAt, expiresAt: adminSessions.expiresAt })
    .from(adminSessions)
    .innerJoin(users, eq(users.id, adminSessions.userId))
    .where(and(isNull(adminSessions.revokedAt), gt(adminSessions.expiresAt, now)))
    .orderBy(desc(adminSessions.createdAt));
}

/** Closes one admin session (a lost or shared device). */
export async function closeAdminSession(db: Db, actorUserId: string, sessionId: string, now: Date): Promise<boolean> {
  const [gone] = await db
    .update(adminSessions)
    .set({ revokedAt: now })
    .where(and(eq(adminSessions.id, sessionId), isNull(adminSessions.revokedAt)))
    .returning({ userId: adminSessions.userId });
  if (!gone) return false;
  await audit(db, actorUserId, "admin_session_closed", sessionId, { owner: gone.userId });
  return true;
}
