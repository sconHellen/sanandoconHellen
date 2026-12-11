/**
 * Admin panel rules against a real PostgreSQL (sign-in with an emailed code since 2026-12-11).
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import { eq, sql } from "drizzle-orm";
import postgres from "postgres";
import * as schema from "../../db/schema.ts";
import type { Db } from "../../db/types.ts";
import * as admin from "../../lib/admin/auth.ts";
import * as ops from "../../lib/admin/ops.ts";
import * as auth from "../../lib/auth/service.ts";
import { hashToken } from "../../lib/auth/tokens.ts";
import * as custom from "../../lib/custom-meditation/service.ts";

const url = process.env.TEST_DATABASE_URL;
let client: ReturnType<typeof postgres>;
let db: Db;
const T0 = new Date("2026-12-01T10:00:00Z");
const at = (minutes: number) => new Date(T0.getTime() + minutes * 60_000);
const ALLOW = new Set(["hellen@correo.com", "keyron@correo.com"]);

before(async () => {
  if (!url) return;
  client = postgres(url, { max: 2, onnotice: () => undefined });
  db = drizzle(client, { schema });
  await db.execute(sql`drop schema if exists public cascade; drop schema if exists drizzle cascade; create schema public`);
  await migrate(db, { migrationsFolder: "db/migrations" });
});
after(async () => {
  if (client) await client.end();
});

test("ADMIN_EMAILS parsing", () => {
  assert.deepEqual([...admin.adminEmails({ ADMIN_EMAILS: " Hellen@Correo.com, keyron@correo.com\n" })], ["hellen@correo.com", "keyron@correo.com"]);
  assert.equal(admin.adminEmails({}).size, 0);
});

test("sign-in code: only allow-listed emails, 12 hours, once, a new code cancels the old one, 5 wrong tries", { skip: !url }, async () => {
  assert.equal(await admin.createAdminCode(db, "intrusa@correo.com", T0, ALLOW), null);
  assert.equal((await db.select().from(schema.users)).length, 0, "no account is created for strangers");

  const first = await admin.createAdminCode(db, " Hellen@correo.com ", T0, ALLOW);
  assert.ok(first);
  assert.match(first.code, /^\d{6}$/);
  const [u] = await db.select().from(schema.users).where(eq(schema.users.email, "hellen@correo.com"));
  assert.equal(u!.isAdmin, true);
  assert.ok(!JSON.stringify(await db.select().from(schema.accessTokens)).includes(first.code), "only a hash is stored");
  assert.deepEqual(await admin.signInWithAdminCode(db, "intrusa@correo.com", first.code, at(1), ALLOW), { ok: false, reason: "wrong" });

  // A new code cancels the previous one.
  const second = await admin.createAdminCode(db, "hellen@correo.com", at(1), ALLOW);
  assert.ok(second);
  if (second.code !== first.code) assert.equal((await admin.signInWithAdminCode(db, "hellen@correo.com", first.code, at(2), ALLOW)).ok, false);
  const ok = await admin.signInWithAdminCode(db, "hellen@correo.com", second.code, at(2), ALLOW);
  assert.ok(ok.ok);
  assert.equal((await admin.validateAdminSession(db, ok.sessionToken, at(3), ALLOW))?.email, "hellen@correo.com");
  assert.equal((await admin.signInWithAdminCode(db, "hellen@correo.com", second.code, at(3), ALLOW)).ok, false, "once");

  // 12 hours.
  const late = await admin.createAdminCode(db, "hellen@correo.com", at(10), ALLOW);
  assert.equal((await admin.signInWithAdminCode(db, "hellen@correo.com", late!.code, at(10 + admin.ADMIN_CODE_HOURS * 60 + 1), ALLOW)).ok, false);

  // Too many wrong codes block the open one, even before the right one is typed.
  const k = await admin.createAdminCode(db, "keyron@correo.com", T0, ALLOW);
  const wrong = k!.code === "000000" ? "111111" : "000000";
  for (let i = 1; i < admin.ADMIN_CODE_MAX_ATTEMPTS; i++) assert.deepEqual(await admin.signInWithAdminCode(db, "keyron@correo.com", wrong, at(1), ALLOW), { ok: false, reason: "wrong" });
  assert.deepEqual(await admin.signInWithAdminCode(db, "keyron@correo.com", wrong, at(1), ALLOW), { ok: false, reason: "blocked" });
  assert.equal((await admin.signInWithAdminCode(db, "keyron@correo.com", k!.code, at(2), ALLOW)).ok, false);

  // An admin code is never a member link, and the email must still be listed.
  assert.equal(await auth.linkIsUsable(db, late!.code, at(11), ["welcome", "login", "device_change"]), false);
  const again = await admin.createAdminCode(db, "keyron@correo.com", at(3), ALLOW);
  assert.equal((await admin.signInWithAdminCode(db, "keyron@correo.com", again!.code, at(4), new Set(["hellen@correo.com"]))).ok, false);
});

test("admin sessions: one week, revocable, and end when the email leaves ADMIN_EMAILS", { skip: !url }, async () => {
  const h = await admin.createAdminCode(db, "hellen@correo.com", T0, ALLOW);
  const r = await admin.signInWithAdminCode(db, "hellen@correo.com", h!.code, T0, ALLOW);
  assert.ok(r.ok);
  const week = admin.ADMIN_SESSION_DAYS * 24 * 60;
  assert.equal((await admin.validateAdminSession(db, r.sessionToken, at(week - 1), ALLOW))?.email, "hellen@correo.com");
  assert.equal(await admin.validateAdminSession(db, r.sessionToken, at(week + 1), ALLOW), null);
  assert.equal(await admin.validateAdminSession(db, r.sessionToken, at(1), new Set(["keyron@correo.com"])), null);
  await admin.revokeAdminSession(db, r.sessionToken, at(2));
  assert.equal(await admin.validateAdminSession(db, r.sessionToken, at(3), ALLOW), null);
});

test("lost device: the other admin closes that session from «Seguridad»", { skip: !url }, async () => {
  const [keyron] = await db.select().from(schema.users).where(eq(schema.users.email, "keyron@correo.com"));
  const h = await admin.createAdminCode(db, "hellen@correo.com", T0, ALLOW);
  const r = await admin.signInWithAdminCode(db, "hellen@correo.com", h!.code, T0, ALLOW);
  assert.ok(r.ok);
  const open = await admin.openAdminSessions(db, at(1));
  const mine = (await admin.validateAdminSession(db, r.sessionToken, at(1), ALLOW))!;
  assert.ok(open.some((o) => o.id === mine.sessionId && o.email === "hellen@correo.com"));
  assert.equal(await admin.closeAdminSession(db, keyron!.id, mine.sessionId, at(5)), true);
  assert.equal(await admin.validateAdminSession(db, r.sessionToken, at(6), ALLOW), null);
  assert.equal(await admin.closeAdminSession(db, keyron!.id, mine.sessionId, at(7)), false, "already closed");
  const [log] = await db.select().from(schema.auditLog).where(eq(schema.auditLog.action, "admin_session_closed"));
  assert.equal(log!.actorUserId, keyron!.id);
});

test("device left under review: approving activates it and keeps the other devices", { skip: !url }, async () => {
  const [m] = await db.insert(schema.users).values({ email: "miembro@correo.com" }).returning();
  const [actor] = await db.select().from(schema.users).where(eq(schema.users.email, "keyron@correo.com"));
  const [old] = await db.insert(schema.devices).values({ userId: m!.id, label: "Chrome en Windows", status: "active" }).returning();
  await db.insert(schema.sessions).values({ userId: m!.id, deviceId: old!.id, tokenHash: "x", expiresAt: at(1000) });
  const [pend] = await db.insert(schema.devices).values({ userId: m!.id, label: "Safari en iPhone", status: "pending_review" }).returning();

  assert.equal((await ops.pendingDevices(db)).length, 1);
  assert.deepEqual(await ops.approveDevice(db, actor!.id, pend!.id, at(1)), { userId: m!.id });
  const devs = await db.select().from(schema.devices).where(eq(schema.devices.userId, m!.id));
  assert.equal(devs.find((d) => d.id === old!.id)?.status, "active");
  assert.equal(devs.find((d) => d.id === pend!.id)?.status, "active");
  const [sess] = await db.select().from(schema.sessions).where(eq(schema.sessions.userId, m!.id));
  assert.equal(sess!.revokedAt, null);

  // The approved browser keeps its device cookie → it signs in as the same device, no new review.
  const r = await auth.signInDevice(db, { userId: m!.id, deviceCookie: pend!.id, label: "Safari en iPhone", now: at(2) });
  assert.equal(r.kind, "same_device");
  assert.equal(await ops.approveDevice(db, actor!.id, pend!.id, at(3)), null, "only pending devices");
});

test("summary counts plans with access and monthly revenue", { skip: !url }, async () => {
  const [m] = await db.select().from(schema.users).where(eq(schema.users.email, "miembro@correo.com"));
  await db.insert(schema.subscriptions).values([
    { userId: m!.id, planKey: "premium_monthly", tier: "premium", period: "monthly", status: "active", hotmartSubscriberCode: "A" },
    { userId: m!.id, planKey: "basic_yearly", tier: "basic", period: "yearly", status: "canceled", hotmartSubscriberCode: "B", currentPeriodEnd: at(60 * 24 * 30) },
  ]);
  const s = await ops.summary(db, at(10));
  assert.equal(s.byPlan.premium_monthly, 1);
  assert.equal(s.byPlan.basic_yearly, 1, "canceled but paid until later still has access");
  assert.equal(s.activeTotal, 2);
  assert.equal(s.monthlyRevenue, 14.9, "canceled plans do not count as recurring revenue");
  assert.equal(s.pendingDevices, 0);
});

test("GDPR export and erasure", { skip: !url }, async () => {
  const [m] = await db.select().from(schema.users).where(eq(schema.users.email, "miembro@correo.com"));
  const [actor] = await db.select().from(schema.users).where(eq(schema.users.email, "keyron@correo.com"));
  await db.insert(schema.emailSignups).values({ list: "gift", email: "miembro@correo.com", consentAt: T0, privacyVersion: "0-draft" });
  await db.insert(schema.hotmartEvents).values({ hotmartEventId: "e1", eventType: "PURCHASE_APPROVED", environment: "sandbox", payload: { data: { buyer: { email: "miembro@correo.com", name: "M" }, purchase: { transaction: "HP1" } } }, status: "processed" });

  const data = await ops.exportPerson(db, actor!.id, m!.id);
  assert.equal(data?.user.email, "miembro@correo.com");
  assert.equal(data?.subscriptions.length, 2);
  assert.equal(data?.emailSignups.length, 1);

  assert.equal(await ops.erasePerson(db, actor!.id, actor!.id, at(1)), false, "admins cannot be erased from the panel");
  assert.equal(await ops.erasePerson(db, actor!.id, m!.id, at(1)), true);
  const [after] = await db.select().from(schema.users).where(eq(schema.users.id, m!.id));
  assert.ok(after!.deletedAt && after!.email.endsWith("@invalid.invalid") && after!.name === null);
  assert.equal((await db.select().from(schema.devices).where(eq(schema.devices.userId, m!.id))).length, 0);
  assert.equal((await db.select().from(schema.emailSignups)).length, 0);
  const subs = await db.select().from(schema.subscriptions).where(eq(schema.subscriptions.userId, m!.id));
  assert.ok(subs.every((s) => s.status === "revoked"));
  const [ev] = await db.select().from(schema.hotmartEvents);
  assert.ok(!JSON.stringify(ev!.payload).includes("miembro@correo.com"));
  assert.equal((ev!.payload as any).data.purchase.transaction, "HP1", "billing facts are kept");
});

test("CSV export escapes quotes and blocks spreadsheet formulas", () => {
  const csv = ops.toCsv([{ email: "a@b.c", name: '=HYPERLINK("x")' }, { email: "d@e.f", name: "Ana, \"la\"" }]);
  assert.equal(csv, 'email,name\r\na@b.c,"\'=HYPERLINK(""x"")"\r\nd@e.f,"Ana, ""la"""\r\n');
});

test("courtesy access: grants the plan until a date, never counts as a sale, can be taken back", { skip: !url }, async () => {
  const [actor] = await db.select().from(schema.users).where(eq(schema.users.email, "keyron@correo.com"));
  const r = await ops.grantCourtesy(db, actor!.id, { email: "Probadora@Correo.com", name: "Pru", planKey: "premium_yearly", days: 30 }, T0);
  assert.equal(r.activated, true);
  const ents = await auth.userEntitlements(db, r.userId, at(60));
  assert.ok(ents.has("custom_meditation") && ents.has("catalog"));
  assert.equal((await auth.userEntitlements(db, r.userId, at(31 * 24 * 60))).size, 0, "ends on its own after 30 days");

  const s = await ops.summary(db, at(60));
  assert.equal(s.courtesyActive, 1);
  assert.equal(s.byPlan.premium_monthly, 0, "courtesy is not counted as a paying plan (the earlier paid one was erased)");
  const people = await ops.listPeople(db, "probadora", 0);
  assert.equal(people.rows[0]?.plan, "courtesy_premium_yearly");
  // Premium yearly as a courtesy works like the paid one: 3 personalised meditations a year.
  const state = await custom.premiumCustomState(db, r.userId, at(60));
  assert.equal(state?.period, "yearly");
  assert.equal(state?.allowance.yearly?.left, 3);
  assert.equal(state?.allowance.canRequest, true);
  await assert.rejects(ops.grantCourtesy(db, actor!.id, { email: "x@correo.com", planKey: "premium_monthly", days: 7 }, T0), "only the plans on sale");
  assert.equal(people.rows[0]?.status, "courtesy_pending", "Pendiente until the person signs in");
  await auth.signInDevice(db, { userId: r.userId, deviceCookie: null, label: "Chrome en Windows", now: at(61) });
  assert.equal((await ops.listPeople(db, "probadora", 0)).rows[0]?.status, "courtesy_active", "Activa once they entered");
  const subs = await ops.listSubscriptions(db, null, 0);
  assert.equal(subs.rows.find((x) => x.userId === r.userId)?.signedIn, true);

  const [sub] = await db.select().from(schema.subscriptions).where(eq(schema.subscriptions.userId, r.userId));
  assert.ok(ops.isCourtesy(sub!.hotmartSubscriberCode));
  assert.equal(await ops.revokeCourtesy(db, actor!.id, sub!.id, at(61)), r.userId);
  assert.equal((await auth.userEntitlements(db, r.userId, at(62))).size, 0, "taken back immediately");
  const [paid] = await db.select().from(schema.subscriptions).where(eq(schema.subscriptions.hotmartSubscriberCode, "A"));
  assert.equal(await ops.revokeCourtesy(db, actor!.id, paid!.id, at(63)), null, "paid subscriptions cannot be revoked as courtesy");
});

