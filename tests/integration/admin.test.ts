/**
 * Admin panel rules against a real PostgreSQL. The WebAuthn ceremony itself is exercised in
 * the browser tests with a virtual authenticator (tests/visual/admin.spec.ts).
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

test("enrolment links: only allow-listed emails, and only while they have no passkey", { skip: !url }, async () => {
  assert.equal(await admin.createEnrollLink(db, "intrusa@correo.com", T0, ALLOW), null);
  assert.equal((await db.select().from(schema.users)).length, 0, "no account is created for strangers");

  const link = await admin.createEnrollLink(db, "Hellen@correo.com", T0, ALLOW);
  assert.ok(link);
  const [u] = await db.select().from(schema.users).where(eq(schema.users.id, link.userId));
  assert.equal(u!.isAdmin, true);
  assert.equal((await admin.enrollLinkUser(db, link.token, at(1)))?.email, "hellen@correo.com");
  assert.equal(await admin.enrollLinkUser(db, link.token, at(16)), null, "expires after 15 minutes");

  // A member link page can never spend an admin link (and vice versa).
  const asMember = await auth.consumeAccessLink(db, link.token, at(1), ["welcome", "login", "device_change"]);
  assert.deepEqual(asMember, { ok: false, reason: "invalid" });
  assert.ok(await admin.enrollLinkUser(db, link.token, at(1)), "still usable for its own purpose");
  assert.equal(await auth.linkIsUsable(db, link.token, at(1), ["welcome", "login", "device_change"]), false);

  // Once a passkey exists, no more email links (a stolen mailbox cannot add a device).
  await db.insert(schema.adminPasskeys).values({ userId: link.userId, credentialId: "cred-1", publicKey: "AA", label: "iPhone" });
  assert.equal(await admin.createEnrollLink(db, "hellen@correo.com", at(2), ALLOW), null);
});

test("admin sessions: 12 hours, revocable, and end when the email leaves ADMIN_EMAILS", { skip: !url }, async () => {
  const [u] = await db.select().from(schema.users).where(eq(schema.users.email, "hellen@correo.com"));
  const token = "t".repeat(43);
  await db.insert(schema.adminSessions).values({ userId: u!.id, tokenHash: hashToken(token), expiresAt: at(12 * 60) });
  assert.equal((await admin.validateAdminSession(db, token, at(1), ALLOW))?.email, "hellen@correo.com");
  assert.equal(await admin.validateAdminSession(db, token, at(12 * 60 + 1), ALLOW), null);
  assert.equal(await admin.validateAdminSession(db, token, at(1), new Set(["keyron@correo.com"])), null);
  await admin.revokeAdminSession(db, token, at(2));
  assert.equal(await admin.validateAdminSession(db, token, at(3), ALLOW), null);
});

test("lost device: the other admin deletes the passkey → signed out and email enrolment works again", { skip: !url }, async () => {
  const keyron = await admin.createEnrollLink(db, "keyron@correo.com", T0, ALLOW);
  assert.ok(keyron);
  const [hellen] = await db.select().from(schema.users).where(eq(schema.users.email, "hellen@correo.com"));
  const [pk] = await db.select().from(schema.adminPasskeys).where(eq(schema.adminPasskeys.userId, hellen!.id));
  const token = "s".repeat(43);
  await db.insert(schema.adminSessions).values({ userId: hellen!.id, tokenHash: hashToken(token), expiresAt: at(600) });

  assert.equal(await admin.deletePasskey(db, keyron.userId, pk!.id, at(5)), true);
  assert.equal(await admin.validateAdminSession(db, token, at(6), ALLOW), null, "her open sessions end");
  assert.ok(await admin.createEnrollLink(db, "hellen@correo.com", at(6), ALLOW), "she can enrol again by email");
  const [log] = await db.select().from(schema.auditLog).where(eq(schema.auditLog.action, "admin_passkey_deleted"));
  assert.equal(log!.actorUserId, keyron.userId);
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
  const r = await ops.grantCourtesy(db, actor!.id, { email: "Probadora@Correo.com", name: "Pru", tier: "premium", days: 30 }, T0);
  assert.equal(r.activated, true);
  const ents = await auth.userEntitlements(db, r.userId, at(60));
  assert.ok(ents.has("custom_meditation") && ents.has("catalog"));
  assert.equal((await auth.userEntitlements(db, r.userId, at(31 * 24 * 60))).size, 0, "ends on its own after 30 days");

  const s = await ops.summary(db, at(60));
  assert.equal(s.courtesyActive, 1);
  assert.equal(s.byPlan.premium_monthly, 0, "courtesy is not counted as a paying plan (the earlier paid one was erased)");
  const people = await ops.listPeople(db, "probadora", 0);
  assert.equal(people.rows[0]?.plan, "courtesy_premium");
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

test("temporary email-link sign-in: only listed admins, once, 15 minutes, never a member link", { skip: !url }, async () => {
  assert.deepEqual([...admin.linkLoginEmails({ ADMIN_EMAILS: "hellen@correo.com,keyron@correo.com", ADMIN_LINK_LOGIN_EMAILS: "Hellen@correo.com, extra@correo.com" })], ["hellen@correo.com"], "must also be an admin");
  const LINK = new Set(["hellen@correo.com"]);
  assert.equal(await admin.createAdminLoginLink(db, "keyron@correo.com", T0, LINK), null, "admins not listed keep the passkey");
  assert.equal(await admin.createAdminLoginLink(db, "nadie@correo.com", T0, LINK), null);

  const token = await admin.createAdminLoginLink(db, "hellen@correo.com", T0, LINK);
  assert.ok(token);
  // A member flow cannot spend it.
  assert.deepEqual(await auth.consumeAccessLink(db, token, at(1), ["welcome", "login", "device_change"]), { ok: false, reason: "invalid" });
  assert.equal((await admin.adminLoginLinkUser(db, token, at(1), LINK))?.email, "hellen@correo.com");
  assert.equal(await admin.adminLoginLinkUser(db, token, at(1), new Set()), null, "removed from the list → link useless");

  const r = await admin.finishLinkLogin(db, token, at(2), LINK);
  assert.ok(r.ok);
  assert.equal((await admin.validateAdminSession(db, r.sessionToken, at(3), ALLOW))?.email, "hellen@correo.com");
  assert.deepEqual(await admin.finishLinkLogin(db, token, at(3), LINK), { ok: false }, "once");

  const late = await admin.createAdminLoginLink(db, "hellen@correo.com", T0, LINK);
  assert.deepEqual(await admin.finishLinkLogin(db, late!, at(16), LINK), { ok: false }, "15 minutes");
});
