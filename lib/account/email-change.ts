/**
 * "Cambiar mi correo" (decision of 2026-12-11). The person types the new address and gets a
 * code there; typing it moves the account to the new address. The old address gets a notice
 * with a "No fui yo" link that puts it back and closes every session. Only hashes of the code
 * and the link are stored. The old address stays linked to the account (previousOwnerOf), so
 * Hotmart notices that still carry it reach the same person.
 */
import { randomInt } from "node:crypto";
import { and, desc, eq, gt, isNotNull, isNull, ne, sql } from "drizzle-orm";
import { ACCESS } from "../../config/access.ts";
import * as schema from "../../db/schema.ts";
import type { Db, Tx } from "../../db/types.ts";
import { generateToken, hashToken } from "../auth/tokens.ts";
import { EMAIL } from "../signups/validate.ts";

const { auditLog, devices, emailChanges, sessions, users } = schema;

const codeHash = (userId: string, email: string, code: string) => hashToken(`email_change:${userId}:${email}:${code}`);
const DAY = 86_400_000;

/** "ana@correo.com" → "an•••@correo.com": enough to recognise it in the history. */
export function maskEmail(email: string): string {
  const [local = "", domain = ""] = email.split("@");
  return `${local.slice(0, Math.min(2, Math.max(1, local.length - 1)))}•••@${domain}`;
}

async function emailTaken(db: Db | Tx, email: string, userId: string): Promise<boolean> {
  const rows = await db.select({ id: users.id }).from(users).where(and(sql`lower(${users.email}) = ${email}`, ne(users.id, userId))).limit(1);
  return rows.length > 0;
}

export type StartResult = { ok: true; code: string; newEmail: string } | { ok: false; reason: "invalid" | "same" | "taken" };

/** Step 1: a new code for the new address (earlier open requests of the person stop working). */
export async function startEmailChange(db: Db, userId: string, rawEmail: string, now: Date): Promise<StartResult> {
  const newEmail = rawEmail.trim().toLowerCase();
  if (!newEmail || newEmail.length > 254 || !EMAIL.test(newEmail)) return { ok: false, reason: "invalid" };
  const [user] = await db.select({ email: users.email }).from(users).where(eq(users.id, userId)).limit(1);
  if (!user) return { ok: false, reason: "invalid" };
  if (user.email.toLowerCase() === newEmail) return { ok: false, reason: "same" };
  if (await emailTaken(db, newEmail, userId)) return { ok: false, reason: "taken" };
  const code = String(randomInt(0, 10 ** ACCESS.codeDigits)).padStart(ACCESS.codeDigits, "0");
  await db.transaction(async (tx) => {
    await tx.update(emailChanges).set({ expiresAt: now }).where(and(eq(emailChanges.userId, userId), isNull(emailChanges.confirmedAt), gt(emailChanges.expiresAt, now)));
    await tx.insert(emailChanges).values({ userId, oldEmail: user.email, newEmail, codeHash: codeHash(userId, newEmail, code), expiresAt: new Date(now.getTime() + ACCESS.emailChangeMinutes * 60_000) });
    await tx.insert(auditLog).values({ actorUserId: userId, action: "email_change_requested", subjectType: "user", subjectId: userId, metadata: { to: maskEmail(newEmail) } });
  });
  return { ok: true, code, newEmail };
}

export type ConfirmResult =
  | { ok: true; oldEmail: string; newEmail: string; revertToken: string }
  | { ok: false; reason: "none" | "wrong" | "blocked" | "taken" };

/** Step 2: the right code moves the account to the new address. */
export async function confirmEmailChange(db: Db, userId: string, rawCode: string, now: Date): Promise<ConfirmResult> {
  const code = rawCode.replace(/\D/g, "");
  return db.transaction(async (tx) => {
    const [open] = await tx
      .select()
      .from(emailChanges)
      .where(and(eq(emailChanges.userId, userId), isNull(emailChanges.confirmedAt), gt(emailChanges.expiresAt, now)))
      .orderBy(desc(emailChanges.createdAt))
      .limit(1)
      .for("update");
    if (!open) return { ok: false, reason: "none" } as const;
    if (open.attempts >= ACCESS.codeMaxAttempts) return { ok: false, reason: "blocked" } as const;
    if (code.length !== ACCESS.codeDigits || open.codeHash !== codeHash(userId, open.newEmail, code)) {
      const attempts = open.attempts + 1;
      await tx.update(emailChanges).set({ attempts }).where(eq(emailChanges.id, open.id));
      return { ok: false, reason: attempts >= ACCESS.codeMaxAttempts ? "blocked" : "wrong" } as const;
    }
    if (await emailTaken(tx, open.newEmail, userId)) return { ok: false, reason: "taken" } as const;
    const revertToken = generateToken();
    await tx.update(users).set({ email: open.newEmail }).where(eq(users.id, userId));
    await tx.update(emailChanges).set({ confirmedAt: now, revertTokenHash: hashToken(revertToken) }).where(eq(emailChanges.id, open.id));
    // Email preferences (unsubscribes) follow the person to the new address.
    await tx
      .update(schema.emailPreferences)
      .set({ email: open.newEmail, updatedAt: now })
      .where(and(sql`lower(${schema.emailPreferences.email}) = lower(${open.oldEmail})`, sql`not exists (select 1 from ${schema.emailPreferences} p where lower(p.email) = ${open.newEmail})`));
    await tx.insert(auditLog).values({ actorUserId: userId, action: "email_changed", subjectType: "user", subjectId: userId, metadata: { from: maskEmail(open.oldEmail), to: maskEmail(open.newEmail) } });
    return { ok: true, oldEmail: open.oldEmail, newEmail: open.newEmail, revertToken } as const;
  });
}

/** Whether a "No fui yo" link can still be used (the page asks before using it). */
export async function revertLinkUsable(db: Db, token: string, now: Date): Promise<boolean> {
  const [row] = await db
    .select({ id: emailChanges.id })
    .from(emailChanges)
    .where(and(eq(emailChanges.revertTokenHash, hashToken(token)), isNull(emailChanges.revertedAt), gt(emailChanges.confirmedAt, new Date(now.getTime() - ACCESS.emailChangeRevertDays * DAY))))
    .limit(1);
  return Boolean(row);
}

export type RevertResult = { ok: true; userId: string; oldEmail: string } | { ok: false; reason: "invalid" | "taken" };

/**
 * "No fui yo" from the old address: the account goes back to it, every device and session is
 * closed (whoever changed it is out), and the person signs in again with a code.
 */
export async function revertEmailChange(db: Db, token: string, now: Date): Promise<RevertResult> {
  if (!token) return { ok: false, reason: "invalid" };
  return db.transaction(async (tx) => {
    const [row] = await tx
      .select()
      .from(emailChanges)
      .where(and(eq(emailChanges.revertTokenHash, hashToken(token)), isNull(emailChanges.revertedAt), gt(emailChanges.confirmedAt, new Date(now.getTime() - ACCESS.emailChangeRevertDays * DAY))))
      .limit(1)
      .for("update");
    if (!row) return { ok: false, reason: "invalid" } as const;
    const oldEmail = row.oldEmail.toLowerCase();
    if (await emailTaken(tx, oldEmail, row.userId)) return { ok: false, reason: "taken" } as const;
    await tx.update(users).set({ email: oldEmail }).where(eq(users.id, row.userId));
    await tx.update(emailChanges).set({ revertedAt: now }).where(eq(emailChanges.id, row.id));
    // Later changes (made by whoever had the account) cannot be undone by their own link either.
    await tx.update(emailChanges).set({ revertedAt: now }).where(and(eq(emailChanges.userId, row.userId), isNull(emailChanges.revertedAt), gt(emailChanges.createdAt, row.createdAt)));
    await tx.update(emailChanges).set({ expiresAt: now }).where(and(eq(emailChanges.userId, row.userId), isNull(emailChanges.confirmedAt), gt(emailChanges.expiresAt, now)));
    await tx.update(sessions).set({ revokedAt: now }).where(and(eq(sessions.userId, row.userId), isNull(sessions.revokedAt)));
    await tx.update(devices).set({ status: "revoked", revokedAt: now }).where(and(eq(devices.userId, row.userId), ne(devices.status, "revoked")));
    await tx.insert(auditLog).values({ actorUserId: row.userId, action: "email_change_reverted", subjectType: "user", subjectId: row.userId, metadata: { back: maskEmail(oldEmail) } });
    return { ok: true, userId: row.userId, oldEmail } as const;
  });
}

/**
 * The account an earlier address now belongs to (confirmed, not undone, latest first), so a
 * Hotmart notice with the purchase email still finds the person after they changed it here.
 */
export async function previousOwnerOf(db: Db | Tx, email: string): Promise<string | null> {
  const [row] = await db
    .select({ userId: emailChanges.userId })
    .from(emailChanges)
    .innerJoin(users, eq(users.id, emailChanges.userId))
    .where(and(sql`lower(${emailChanges.oldEmail}) = ${email.trim().toLowerCase()}`, isNotNull(emailChanges.confirmedAt), isNull(emailChanges.revertedAt), isNull(users.deletedAt)))
    .orderBy(desc(emailChanges.confirmedAt))
    .limit(1);
  return row?.userId ?? null;
}

/** The request waiting for its code, if any (to show step 2 again after a reload). */
export async function pendingEmailChange(db: Db, userId: string, now: Date): Promise<string | null> {
  const [row] = await db
    .select({ newEmail: emailChanges.newEmail, attempts: emailChanges.attempts })
    .from(emailChanges)
    .where(and(eq(emailChanges.userId, userId), isNull(emailChanges.confirmedAt), gt(emailChanges.expiresAt, now)))
    .orderBy(desc(emailChanges.createdAt))
    .limit(1);
  return row && row.attempts < ACCESS.codeMaxAttempts ? row.newEmail : null;
}
