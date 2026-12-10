/**
 * Access service (brief §8): single-use links, one active device, sessions, legal
 * acceptance and one active playback per account. Takes the Drizzle instance as a parameter
 * so routes, Server Actions and the integration tests share the same code.
 */
import { and, count, eq, gt, inArray, isNull, lt, ne, sql } from "drizzle-orm";
import { ACCESS } from "../../config/access.ts";
import * as schema from "../../db/schema.ts";
import type { Db, Tx } from "../../db/types.ts";
import { LEGAL_VERSIONS } from "../legal/versions.ts";
import { generateToken, hashToken } from "./tokens.ts";

const { accessTokens, auditLog, devices, entitlements, legalAcceptances, legalDocuments, playbackLocks, sessions, users } = schema;
const MIN = 60 * 1000;
const DAY = 24 * 60 * MIN;

export type LinkPurpose = "welcome" | "login" | "device_change" | "revoke_device" | "admin_enroll" | "admin_login";

// ---------------------------------------------------------------- users

export async function findActiveUserByEmail(db: Db, email: string) {
  const rows = await db
    .select({ id: users.id, email: users.email, name: users.name })
    .from(users)
    .where(and(sql`lower(${users.email}) = ${email.trim().toLowerCase()}`, isNull(users.deletedAt), isNull(users.suspendedAt)))
    .limit(1);
  return rows[0] ?? null;
}

/** Entitlement keys the user holds right now. */
export async function userEntitlements(db: Db | Tx, userId: string, now: Date): Promise<Set<string>> {
  const rows = await db.select({ key: entitlements.key, expiresAt: entitlements.expiresAt }).from(entitlements).where(eq(entitlements.userId, userId));
  return new Set(rows.filter((r) => r.expiresAt === null || r.expiresAt > now).map((r) => r.key));
}

// ---------------------------------------------------------------- links

/** Creates a single-use link token. Returns the plain token (only its hash is stored). */
export async function createAccessLink(db: Db | Tx, userId: string, purpose: LinkPurpose, now: Date, deviceId?: string): Promise<string> {
  const token = generateToken();
  const ttl = purpose === "revoke_device" ? ACCESS.revokeLinkDays * DAY : ACCESS.linkMinutes * MIN;
  await db.insert(accessTokens).values({ userId, tokenHash: hashToken(token), purpose, deviceId: deviceId ?? null, expiresAt: new Date(now.getTime() + ttl) });
  return token;
}

export type ConsumeResult =
  | { ok: true; userId: string; purpose: LinkPurpose; deviceId: string | null }
  | { ok: false; reason: "invalid" | "expired" | "used" };

/** Marks a link as used atomically (two clicks cannot both succeed). */
export async function consumeAccessLink(db: Db | Tx, token: string, now: Date, expected?: LinkPurpose[]): Promise<ConsumeResult> {
  if (!token || token.length > 200) return { ok: false, reason: "invalid" };
  const hash = hashToken(token);
  const used = await db
    .update(accessTokens)
    .set({ usedAt: now })
    // The purpose is part of the condition: a link of another kind is never spent here.
    .where(and(eq(accessTokens.tokenHash, hash), isNull(accessTokens.usedAt), gt(accessTokens.expiresAt, now), expected ? inArray(accessTokens.purpose, expected) : undefined))
    .returning({ userId: accessTokens.userId, purpose: accessTokens.purpose, deviceId: accessTokens.deviceId });
  const row = used[0];
  if (row) return { ok: true, userId: row.userId, purpose: row.purpose, deviceId: row.deviceId };
  const existing = await db.select({ usedAt: accessTokens.usedAt, expiresAt: accessTokens.expiresAt, purpose: accessTokens.purpose }).from(accessTokens).where(eq(accessTokens.tokenHash, hash)).limit(1);
  if (!existing[0] || (expected && !expected.includes(existing[0].purpose))) return { ok: false, reason: "invalid" };
  return { ok: false, reason: existing[0].usedAt ? "used" : "expired" };
}

/** Peeks whether a link is still usable, without consuming it (for the confirmation page). */
export async function linkIsUsable(db: Db, token: string, now: Date, purposes?: LinkPurpose[]): Promise<boolean> {
  if (!token || token.length > 200) return false;
  const rows = await db
    .select({ id: accessTokens.id })
    .from(accessTokens)
    .where(and(eq(accessTokens.tokenHash, hashToken(token)), isNull(accessTokens.usedAt), gt(accessTokens.expiresAt, now), purposes ? inArray(accessTokens.purpose, purposes) : undefined))
    .limit(1);
  return Boolean(rows[0]);
}

// ---------------------------------------------------------------- devices & sessions

async function createSession(tx: Tx, userId: string, deviceId: string, now: Date): Promise<string> {
  const token = generateToken();
  await tx.insert(sessions).values({ userId, deviceId, tokenHash: hashToken(token), expiresAt: new Date(now.getTime() + ACCESS.sessionDays * DAY) });
  return token;
}

export type SignInResult =
  | { kind: "same_device"; sessionToken: string; deviceId: string }
  | { kind: "new_device"; sessionToken: string; deviceId: string; replacedDeviceIds: string[] }
  | { kind: "pending_review"; deviceId: string };

/**
 * Signs the user in on this browser after a valid link.
 * - Same active device (device cookie matches): new session, nothing else changes.
 * - Another device: the previous one is revoked and its sessions closed (brief §8.1.5),
 *   unless the monthly device-change limit is exceeded → pending manual review (§8.1.7).
 * Only one session is ever active per account.
 */
export async function signInDevice(db: Db, input: { userId: string; deviceCookie: string | null; label: string; now: Date }): Promise<SignInResult> {
  const { userId, deviceCookie, label, now } = input;
  return db.transaction(async (tx) => {
    // Serialise concurrent sign-ins of the same account.
    await tx.execute(sql`select id from ${users} where id = ${userId} for update`);

    const active = (await tx.select().from(devices).where(and(eq(devices.userId, userId), eq(devices.status, "active")))).at(0);

    if (active && deviceCookie && active.id === deviceCookie) {
      await tx.update(sessions).set({ revokedAt: now }).where(and(eq(sessions.userId, userId), isNull(sessions.revokedAt)));
      await tx.update(devices).set({ lastSeenAt: now }).where(eq(devices.id, active.id));
      const sessionToken = await createSession(tx, userId, active.id, now);
      await tx.insert(auditLog).values({ actorUserId: userId, action: "login", subjectType: "device", subjectId: active.id, metadata: { same_device: true } });
      return { kind: "same_device", sessionToken, deviceId: active.id };
    }

    const since = new Date(now.getTime() - 30 * DAY);
    const everBefore = (await tx.select({ value: count() }).from(devices).where(and(eq(devices.userId, userId), lt(devices.createdAt, since))))[0]?.value ?? 0;
    const recent = (await tx.select({ value: count() }).from(devices).where(and(eq(devices.userId, userId), gt(devices.createdAt, since))))[0]?.value ?? 0;
    // The first device of a brand-new account is not a "change".
    const changesUsed = everBefore > 0 ? recent : Math.max(0, recent - 1);
    const isChange = Boolean(active) || everBefore + recent > 0;

    if (isChange && changesUsed >= ACCESS.deviceChangesPer30Days) {
      const [pending] = await tx.insert(devices).values({ userId, label, status: "pending_review", createdAt: now }).returning({ id: devices.id });
      await tx.insert(auditLog).values({ actorUserId: userId, action: "device_change_pending", subjectType: "device", subjectId: pending!.id, metadata: { label, changes_in_30_days: changesUsed } });
      return { kind: "pending_review", deviceId: pending!.id };
    }

    const replaced = await tx
      .update(devices)
      .set({ status: "revoked", revokedAt: now })
      .where(and(eq(devices.userId, userId), eq(devices.status, "active")))
      .returning({ id: devices.id });
    await tx.update(sessions).set({ revokedAt: now }).where(and(eq(sessions.userId, userId), isNull(sessions.revokedAt)));
    const [device] = await tx.insert(devices).values({ userId, label, status: "active", lastSeenAt: now, createdAt: now }).returning({ id: devices.id });
    const sessionToken = await createSession(tx, userId, device!.id, now);
    await tx.insert(auditLog).values({
      actorUserId: userId,
      action: replaced.length ? "device_changed" : "login",
      subjectType: "device",
      subjectId: device!.id,
      metadata: { label, replaced: replaced.map((r) => r.id) },
    });
    return { kind: "new_device", sessionToken, deviceId: device!.id, replacedDeviceIds: replaced.map((r) => r.id) };
  });
}

export interface ValidSession {
  sessionId: string;
  userId: string;
  deviceId: string;
  email: string;
  name: string | null;
}

/** A session is valid only while it is unexpired, not revoked and its device is still active. */
export async function validateSession(db: Db, token: string | null | undefined, now: Date): Promise<ValidSession | null> {
  if (!token || token.length > 200) return null;
  const rows = await db
    .select({ sessionId: sessions.id, userId: sessions.userId, deviceId: sessions.deviceId, email: users.email, name: users.name, lastSeen: devices.lastSeenAt })
    .from(sessions)
    .innerJoin(devices, eq(devices.id, sessions.deviceId))
    .innerJoin(users, eq(users.id, sessions.userId))
    .where(and(eq(sessions.tokenHash, hashToken(token)), isNull(sessions.revokedAt), gt(sessions.expiresAt, now), eq(devices.status, "active"), isNull(users.deletedAt), isNull(users.suspendedAt)))
    .limit(1);
  const row = rows[0];
  if (!row) return null;
  if (!row.lastSeen || now.getTime() - row.lastSeen.getTime() > 5 * MIN) {
    await db.update(devices).set({ lastSeenAt: now }).where(eq(devices.id, row.deviceId));
  }
  return { sessionId: row.sessionId, userId: row.userId, deviceId: row.deviceId, email: row.email, name: row.name };
}

export async function revokeSessionToken(db: Db, token: string, now: Date): Promise<void> {
  await db.update(sessions).set({ revokedAt: now }).where(and(eq(sessions.tokenHash, hashToken(token)), isNull(sessions.revokedAt)));
}

/** "No fui yo": revokes the device named in the link and closes its sessions. */
export async function revokeDeviceWithLink(db: Db, token: string, now: Date): Promise<{ ok: true; userId: string } | { ok: false; reason: string }> {
  return db.transaction(async (tx) => {
    const consumed = await consumeAccessLink(tx, token, now, ["revoke_device"]);
    if (!consumed.ok) return { ok: false, reason: consumed.reason };
    if (!consumed.deviceId) return { ok: false, reason: "invalid" };
    await tx
      .update(devices)
      .set({ status: "revoked", revokedAt: now })
      .where(and(eq(devices.id, consumed.deviceId), eq(devices.userId, consumed.userId), ne(devices.status, "revoked")));
    await tx.update(sessions).set({ revokedAt: now }).where(and(eq(sessions.deviceId, consumed.deviceId), isNull(sessions.revokedAt)));
    await tx.insert(auditLog).values({ actorUserId: consumed.userId, action: "device_revoked_by_owner", subjectType: "device", subjectId: consumed.deviceId });
    return { ok: true, userId: consumed.userId };
  });
}

// ---------------------------------------------------------------- legal

export type LegalKind = keyof typeof LEGAL_VERSIONS;
export const LEGAL_KINDS = Object.keys(LEGAL_VERSIONS) as LegalKind[];
const LEGAL_TITLES: Record<LegalKind, string> = {
  terms: "Términos y condiciones",
  privacy: "Política de privacidad",
  cookies: "Política de cookies",
};

/** Makes sure a row exists for the current version of each legal document; returns their ids. */
export async function ensureLegalDocuments(db: Db | Tx): Promise<Record<LegalKind, string>> {
  const out = {} as Record<LegalKind, string>;
  for (const kind of LEGAL_KINDS) {
    const version = LEGAL_VERSIONS[kind];
    await db
      .insert(legalDocuments)
      .values({ kind, version, title: LEGAL_TITLES[kind], body: "[PENDIENTE: texto legal definitivo]", publishedAt: new Date() })
      .onConflictDoNothing({ target: [legalDocuments.kind, legalDocuments.version] });
    const [row] = await db.select({ id: legalDocuments.id }).from(legalDocuments).where(and(eq(legalDocuments.kind, kind), eq(legalDocuments.version, version))).limit(1);
    out[kind] = row!.id;
  }
  return out;
}

/** Documents whose CURRENT version the user has not accepted yet (a new version asks again). */
export async function pendingLegal(db: Db, userId: string): Promise<LegalKind[]> {
  const ids = await ensureLegalDocuments(db);
  const accepted = await db.select({ documentId: legalAcceptances.documentId }).from(legalAcceptances).where(eq(legalAcceptances.userId, userId));
  const done = new Set(accepted.map((a) => a.documentId));
  return LEGAL_KINDS.filter((k) => !done.has(ids[k]));
}

/** Records acceptance of the current versions (version, date/time and device are kept). */
export async function acceptLegal(db: Db, userId: string, deviceId: string, kinds: LegalKind[], now: Date): Promise<void> {
  const ids = await ensureLegalDocuments(db);
  await db.transaction(async (tx) => {
    for (const kind of kinds) {
      await tx.insert(legalAcceptances).values({ userId, documentId: ids[kind], deviceId, acceptedAt: now }).onConflictDoNothing();
    }
    await tx.insert(auditLog).values({ actorUserId: userId, action: "legal_accepted", subjectType: "user", subjectId: userId, metadata: { versions: Object.fromEntries(kinds.map((k) => [k, LEGAL_VERSIONS[k]])), device: deviceId } });
  });
}

// ---------------------------------------------------------------- playback

/** The newest player takes over: any previous playback stops at its next heartbeat. */
export async function startPlayback(db: Db, userId: string, sessionId: string, playbackId: string, now: Date): Promise<void> {
  await db
    .insert(playbackLocks)
    .values({ userId, sessionId, playbackId, heartbeatAt: now })
    .onConflictDoUpdate({ target: playbackLocks.userId, set: { sessionId, playbackId, heartbeatAt: now } });
}

/** "ok" keeps playing; "stop" means another player took over (or the lock was released). */
export async function heartbeatPlayback(db: Db, userId: string, playbackId: string, now: Date): Promise<"ok" | "stop"> {
  const updated = await db
    .update(playbackLocks)
    .set({ heartbeatAt: now })
    .where(and(eq(playbackLocks.userId, userId), eq(playbackLocks.playbackId, playbackId)))
    .returning({ userId: playbackLocks.userId });
  return updated.length ? "ok" : "stop";
}

export async function stopPlayback(db: Db, userId: string, playbackId: string): Promise<void> {
  await db.delete(playbackLocks).where(and(eq(playbackLocks.userId, userId), eq(playbackLocks.playbackId, playbackId)));
}
