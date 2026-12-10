/**
 * Sign-in codes (owners' decision of 2026-12-10, like a members' club): the person types their
 * purchase email, gets a 6-digit code by email and types it here. A code works once, for
 * ACCESS.codeHours, and stops working after ACCESS.codeMaxAttempts wrong codes.
 * Only a hash of (user, code) is stored.
 */
import { randomInt } from "node:crypto";
import { and, eq, gt, isNull, lt, sql } from "drizzle-orm";
import { ACCESS } from "../../config/access.ts";
import * as schema from "../../db/schema.ts";
import type { Db } from "../../db/types.ts";
import { hashToken } from "./tokens.ts";

const { accessTokens, auditLog } = schema;

const codeHash = (userId: string, code: string) => hashToken(`login_code:${userId}:${code}`);

/** Keeps the digits only ("123 456", "123-456" → "123456"). */
export const normalizeCode = (raw: string) => raw.replace(/\D/g, "");

/** Creates a new code for the user and returns it (to be emailed). Earlier codes keep working. */
export async function createLoginCode(db: Db, userId: string, now: Date): Promise<string> {
  for (let i = 0; i < 5; i++) {
    const code = String(randomInt(0, 10 ** ACCESS.codeDigits)).padStart(ACCESS.codeDigits, "0");
    const rows = await db
      .insert(accessTokens)
      .values({ userId, tokenHash: codeHash(userId, code), purpose: "login_code", expiresAt: new Date(now.getTime() + ACCESS.codeHours * 3600_000) })
      .onConflictDoNothing()
      .returning({ id: accessTokens.id });
    if (rows.length) {
      await db.insert(auditLog).values({ actorUserId: userId, action: "login_code_sent", subjectType: "user", subjectId: userId });
      return code;
    }
  }
  throw new Error("could not create a unique sign-in code");
}

export type CodeResult = { ok: true } | { ok: false; reason: "wrong" | "blocked" };

/** Spends the code if it is right; a wrong one counts against every open code of the user. */
export async function redeemLoginCode(db: Db, userId: string, rawCode: string, now: Date): Promise<CodeResult> {
  const code = normalizeCode(rawCode);
  const open = and(eq(accessTokens.userId, userId), eq(accessTokens.purpose, "login_code"), isNull(accessTokens.usedAt), gt(accessTokens.expiresAt, now), lt(accessTokens.attempts, ACCESS.codeMaxAttempts));
  if (code.length === ACCESS.codeDigits) {
    const used = await db
      .update(accessTokens)
      .set({ usedAt: now })
      .where(and(open, eq(accessTokens.tokenHash, codeHash(userId, code))))
      .returning({ id: accessTokens.id });
    if (used.length) return { ok: true };
  }
  const left = await db
    .update(accessTokens)
    .set({ attempts: sql`${accessTokens.attempts} + 1` })
    .where(open)
    .returning({ attempts: accessTokens.attempts });
  await db.insert(auditLog).values({ actorUserId: userId, action: "login_code_wrong", subjectType: "user", subjectId: userId });
  return { ok: false, reason: left.some((r) => r.attempts < ACCESS.codeMaxAttempts) ? "wrong" : "blocked" };
}
