/**
 * Access rules of brief §8, one test per case, against a real PostgreSQL
 * (TEST_DATABASE_URL=... npm run test:integration). Skipped without TEST_DATABASE_URL.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import { eq, sql } from "drizzle-orm";
import postgres from "postgres";
import * as schema from "../../db/schema.ts";
import type { Db } from "../../db/types.ts";
import { ACCESS } from "../../config/access.ts";
import { LEGAL_VERSIONS } from "../../lib/legal/versions.ts";
import { hashToken } from "../../lib/auth/tokens.ts";
import * as auth from "../../lib/auth/service.ts";

const url = process.env.TEST_DATABASE_URL;
let client: ReturnType<typeof postgres>;
let db: Db;
const T0 = new Date("2026-12-01T10:00:00Z");
const at = (minutes: number) => new Date(T0.getTime() + minutes * 60_000);
let userId = "";

before(async () => {
  if (!url) return;
  client = postgres(url, { max: 2, onnotice: () => undefined });
  db = drizzle(client, { schema });
  await db.execute(sql`drop schema if exists public cascade; drop schema if exists drizzle cascade; create schema public`);
  await migrate(db, { migrationsFolder: "db/migrations" });
  const [u] = await db.insert(schema.users).values({ email: "compradora@correo.com", name: "Ana" }).returning();
  userId = u!.id;
});
after(async () => {
  if (client) await client.end();
});

test("§8.1.2 link: 32+ random bytes, only the hash is stored, single use, expires in 15 minutes", { skip: !url }, async () => {
  const token = await auth.createAccessLink(db, userId, "welcome", T0);
  assert.ok(Buffer.from(token, "base64url").length >= 32);
  const rows = await db.select().from(schema.accessTokens);
  assert.equal(rows.length, 1);
  assert.equal(rows[0]!.tokenHash, hashToken(token));
  assert.ok(!JSON.stringify(rows).includes(token), "plain token never stored");
  assert.equal(rows[0]!.expiresAt.getTime() - T0.getTime(), ACCESS.linkMinutes * 60_000);

  assert.equal(await auth.linkIsUsable(db, token, at(1)), true); // the confirmation page does NOT consume it
  assert.equal(await auth.linkIsUsable(db, token, at(1)), true);
  const first = await auth.consumeAccessLink(db, token, at(2));
  assert.ok(first.ok);
  const second = await auth.consumeAccessLink(db, token, at(3));
  assert.deepEqual(second, { ok: false, reason: "used" });

  const late = await auth.createAccessLink(db, userId, "login", T0);
  assert.deepEqual(await auth.consumeAccessLink(db, late, at(16)), { ok: false, reason: "expired" });
  assert.deepEqual(await auth.consumeAccessLink(db, "no-existe", T0), { ok: false, reason: "invalid" });
});

test("§8.1.2 two simultaneous clicks: only one wins", { skip: !url }, async () => {
  const token = await auth.createAccessLink(db, userId, "login", T0);
  const results = await Promise.all([auth.consumeAccessLink(db, token, at(1)), auth.consumeAccessLink(db, token, at(1))]);
  assert.equal(results.filter((r) => r.ok).length, 1);
});

let firstSession = "";
let firstDevice = "";
test("§8.1.4 first sign-in binds the device and opens a session", { skip: !url }, async () => {
  const r = await auth.signInDevice(db, { userId, deviceCookie: null, label: "Chrome en Windows", now: at(5) });
  assert.equal(r.kind, "new_device");
  if (r.kind !== "new_device") return;
  assert.deepEqual(r.replacedDeviceIds, []);
  firstSession = r.sessionToken;
  firstDevice = r.deviceId;
  const v = await auth.validateSession(db, firstSession, at(6));
  assert.equal(v?.userId, userId);
  assert.equal(v?.deviceId, firstDevice);
  const [s] = await db.select().from(schema.sessions);
  assert.equal(s!.tokenHash, hashToken(firstSession), "only the session hash is stored");
});

test("§8.1.3 legal: nothing accepted → all three pending; after accepting none; a new version asks again", { skip: !url }, async () => {
  assert.deepEqual(await auth.pendingLegal(db, userId), ["terms", "privacy", "cookies"]);
  await auth.acceptLegal(db, userId, firstDevice, ["terms", "privacy", "cookies"], at(7));
  assert.deepEqual(await auth.pendingLegal(db, userId), []);
  const acc = await db.select().from(schema.legalAcceptances);
  assert.equal(acc.length, 3);
  assert.ok(acc.every((a) => a.deviceId === firstDevice && a.acceptedAt.getTime() === at(7).getTime()), "date/time and device recorded");

  const original = LEGAL_VERSIONS.privacy;
  (LEGAL_VERSIONS as Record<string, string>).privacy = "2-test";
  try {
    assert.deepEqual(await auth.pendingLegal(db, userId), ["privacy"]);
  } finally {
    (LEGAL_VERSIONS as Record<string, string>).privacy = original;
  }
});

test("same device signing in again keeps the device and replaces the session", { skip: !url }, async () => {
  const r = await auth.signInDevice(db, { userId, deviceCookie: firstDevice, label: "Chrome en Windows", now: at(10) });
  assert.equal(r.kind, "same_device");
  assert.equal(await auth.validateSession(db, firstSession, at(11)), null, "old session closed: one session per account");
  if (r.kind === "same_device") firstSession = r.sessionToken;
  assert.ok(await auth.validateSession(db, firstSession, at(11)));
});

let secondDevice = "";
test("§8.1.5 new device: the previous one is revoked and its session ends on the next request", { skip: !url }, async () => {
  const r = await auth.signInDevice(db, { userId, deviceCookie: null, label: "Safari en iPhone", now: at(20) });
  assert.equal(r.kind, "new_device");
  if (r.kind !== "new_device") return;
  assert.deepEqual(r.replacedDeviceIds, [firstDevice]);
  secondDevice = r.deviceId;
  assert.equal(await auth.validateSession(db, firstSession, at(21)), null);
  assert.ok(await auth.validateSession(db, r.sessionToken, at(21)));
  const actives = await db.select().from(schema.devices).where(eq(schema.devices.status, "active"));
  assert.equal(actives.length, 1, "never two active devices");
  const log = await db.select().from(schema.auditLog).where(eq(schema.auditLog.action, "device_changed"));
  assert.equal(log.length, 1);
});

test("§8.1.5 'No fui yo' link revokes that device and closes its sessions (single use)", { skip: !url }, async () => {
  const token = await auth.createAccessLink(db, userId, "revoke_device", at(22), secondDevice);
  const r = await auth.revokeDeviceWithLink(db, token, at(23));
  assert.ok(r.ok);
  const [d] = await db.select().from(schema.devices).where(eq(schema.devices.id, secondDevice));
  assert.equal(d!.status, "revoked");
  const open = await db.select().from(schema.sessions).where(sql`${schema.sessions.deviceId} = ${secondDevice} and ${schema.sessions.revokedAt} is null`);
  assert.equal(open.length, 0);
  assert.deepEqual(await auth.revokeDeviceWithLink(db, token, at(24)), { ok: false, reason: "used" });
  // A login link cannot be used as a revoke link.
  const login = await auth.createAccessLink(db, userId, "login", at(24));
  assert.equal((await auth.revokeDeviceWithLink(db, login, at(25))).ok, false);
});

test("§8.1.7 more than 3 device changes in 30 days → pending manual review, no session", { skip: !url }, async () => {
  // This month: first device (at 5) + changes at 20 and 30 → a third change is still allowed…
  const third = await auth.signInDevice(db, { userId, deviceCookie: null, label: "Firefox en Mac", now: at(30) });
  assert.equal(third.kind, "new_device");
  const fourth = await auth.signInDevice(db, { userId, deviceCookie: null, label: "Opera en Windows", now: at(35) });
  assert.equal(fourth.kind, "new_device", "3rd change of the month: allowed");
  // …the 4th change in 30 days exceeds the limit.
  const blocked = await auth.signInDevice(db, { userId, deviceCookie: null, label: "Chrome en Android", now: at(40) });
  assert.equal(blocked.kind, "pending_review");
  const [d] = await db.select().from(schema.devices).where(eq(schema.devices.label, "Chrome en Android"));
  assert.equal(d!.status, "pending_review");
  if (fourth.kind === "new_device") assert.ok(await auth.validateSession(db, fourth.sessionToken, at(41)), "the current device keeps working");
  // 31 days later the window has passed.
  const later = await auth.signInDevice(db, { userId, deviceCookie: null, label: "Chrome en Android", now: new Date(at(40).getTime() + 31 * 86_400_000) });
  assert.equal(later.kind, "new_device");
});

test("§8.1.6 one playback per account: the newest player takes over", { skip: !url }, async () => {
  const [s] = await db.select().from(schema.sessions).where(sql`${schema.sessions.revokedAt} is null`).limit(1);
  await auth.startPlayback(db, userId, s!.id, "tab-A", at(50));
  assert.equal(await auth.heartbeatPlayback(db, userId, "tab-A", at(50.5)), "ok");
  await auth.startPlayback(db, userId, s!.id, "tab-B", at(51));
  assert.equal(await auth.heartbeatPlayback(db, userId, "tab-A", at(51.5)), "stop");
  assert.equal(await auth.heartbeatPlayback(db, userId, "tab-B", at(51.5)), "ok");
  await auth.stopPlayback(db, userId, "tab-B");
  assert.equal(await auth.heartbeatPlayback(db, userId, "tab-B", at(52)), "stop");
});

test("sessions expire, can be closed (logout) and die with a deleted account", { skip: !url }, async () => {
  const [u2] = await db.insert(schema.users).values({ email: "otra@correo.com" }).returning();
  const open = async (minute: number) => {
    const r = await auth.signInDevice(db, { userId: u2!.id, deviceCookie: null, label: "Edge en Windows", now: at(minute) });
    assert.notEqual(r.kind, "pending_review");
    return r.kind === "pending_review" ? "" : r.sessionToken;
  };
  const s1 = await open(60);
  assert.equal(await auth.validateSession(db, s1, new Date(at(60).getTime() + (ACCESS.sessionDays + 1) * 86_400_000)), null, "expired");
  await auth.revokeSessionToken(db, s1, at(61));
  assert.equal(await auth.validateSession(db, s1, at(62)), null, "logged out");
  const s2 = await open(63);
  assert.ok(await auth.validateSession(db, s2, at(64)));
  await db.update(schema.users).set({ deletedAt: at(65) }).where(eq(schema.users.id, u2!.id));
  assert.equal(await auth.validateSession(db, s2, at(66)), null, "deleted account");
  assert.equal(await auth.validateSession(db, "", at(66)), null);
});

test("entitlements: only unexpired keys count", { skip: !url }, async () => {
  await db.insert(schema.entitlements).values([
    { userId, key: "catalog", expiresAt: null },
    { userId, key: "breathing", expiresAt: at(100) },
    { userId, key: "community", expiresAt: at(-1) },
  ]);
  assert.deepEqual([...(await auth.userEntitlements(db, userId, at(90)))].sort(), ["breathing", "catalog"]);
  assert.deepEqual([...(await auth.userEntitlements(db, userId, at(101)))].sort(), ["catalog"]);
});
