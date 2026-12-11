/**
 * "Mi cuenta" (decision of 2026-12-11): changing the email with a code, «No fui yo» from the old
 * address, the security history, and Hotmart notices that still carry the old address.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import { eq, sql } from "drizzle-orm";
import postgres from "postgres";
import * as schema from "../../db/schema.ts";
import type { Db } from "../../db/types.ts";
import { ACCESS } from "../../config/access.ts";
import { PLANS } from "../../config/plans.ts";
import * as change from "../../lib/account/email-change.ts";
import { securityOverview } from "../../lib/account/security.ts";
import { signInDevice } from "../../lib/auth/service.ts";
import { parseHotmartEvent } from "../../lib/hotmart/events.ts";
import { processStoredEvent, storeEvent } from "../../lib/hotmart/repo.ts";

const url = process.env.TEST_DATABASE_URL;
let client: ReturnType<typeof postgres>;
let db: Db;
const T0 = new Date("2026-12-11T10:00:00Z");
const at = (minutes: number) => new Date(T0.getTime() + minutes * 60_000);

PLANS.premium_monthly.hotmart.sandbox = { productId: "213344", planId: "711459", offerCode: "n82b9jqz", checkoutUrl: "" };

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

const user = async (email: string) => (await db.insert(schema.users).values({ email, name: "Ana" }).returning())[0]!.id;
const emailOf = async (id: string) => (await db.select({ e: schema.users.email }).from(schema.users).where(eq(schema.users.id, id)))[0]!.e;

test("email change: a code to the new address moves the account; only hashes are stored", { skip: !url }, async () => {
  const id = await user("ana@correo.com");
  assert.deepEqual(await change.startEmailChange(db, id, "nada", T0), { ok: false, reason: "invalid" });
  assert.deepEqual(await change.startEmailChange(db, id, "ANA@correo.com", T0), { ok: false, reason: "same" });
  await user("otra@correo.com");
  assert.deepEqual(await change.startEmailChange(db, id, "otra@correo.com", T0), { ok: false, reason: "taken" });

  const started = await change.startEmailChange(db, id, " Ana.Nueva@Correo.com ", T0);
  assert.ok(started.ok);
  assert.equal(started.newEmail, "ana.nueva@correo.com");
  assert.equal(await change.pendingEmailChange(db, id, at(1)), "ana.nueva@correo.com");
  const rows = await db.select().from(schema.emailChanges);
  assert.ok(!JSON.stringify(rows).includes(started.code), "plain code never stored");

  assert.deepEqual(await change.confirmEmailChange(db, id, "000000" === started.code ? "111111" : "000000", at(1)), { ok: false, reason: "wrong" });
  assert.equal(await emailOf(id), "ana@correo.com");
  const ok = await change.confirmEmailChange(db, id, started.code, at(2));
  assert.ok(ok.ok);
  assert.equal(ok.oldEmail, "ana@correo.com");
  assert.equal(await emailOf(id), "ana.nueva@correo.com");
  assert.deepEqual(await change.confirmEmailChange(db, id, started.code, at(3)), { ok: false, reason: "none" }, "a code works once");
  assert.equal(await change.previousOwnerOf(db, "ANA@correo.com"), id);
});

test("email change: the code expires, and too many wrong codes block it", { skip: !url }, async () => {
  const id = await user("luz@correo.com");
  const a = await change.startEmailChange(db, id, "luz2@correo.com", T0);
  assert.ok(a.ok);
  assert.deepEqual(await change.confirmEmailChange(db, id, a.code, at(ACCESS.emailChangeMinutes + 1)), { ok: false, reason: "none" });
  const b = await change.startEmailChange(db, id, "luz2@correo.com", at(40));
  assert.ok(b.ok);
  const wrong = b.code === "999999" ? "888888" : "999999";
  for (let i = 1; i < ACCESS.codeMaxAttempts; i++) assert.equal((await change.confirmEmailChange(db, id, wrong, at(41))).ok, false);
  assert.deepEqual(await change.confirmEmailChange(db, id, wrong, at(41)), { ok: false, reason: "blocked" });
  assert.deepEqual(await change.confirmEmailChange(db, id, b.code, at(42)), { ok: false, reason: "blocked" }, "even the right code, once blocked");
  assert.equal(await emailOf(id), "luz@correo.com");
});

test("«No fui yo»: the old address comes back, every session closes, the link works once", { skip: !url }, async () => {
  const id = await user("sol@correo.com");
  await signInDevice(db, { userId: id, deviceCookie: null, label: "Chrome en Windows", now: T0 });
  const s = await change.startEmailChange(db, id, "intruso@correo.com", at(1));
  assert.ok(s.ok);
  const c = await change.confirmEmailChange(db, id, s.code, at(2));
  assert.ok(c.ok);
  assert.equal(await change.revertLinkUsable(db, c.revertToken, at(3)), true);
  const r = await change.revertEmailChange(db, c.revertToken, at(4));
  assert.deepEqual(r, { ok: true, userId: id, oldEmail: "sol@correo.com" });
  assert.equal(await emailOf(id), "sol@correo.com");
  const open = await db.execute(sql`select count(*)::int as n from sessions where user_id = ${id} and revoked_at is null`);
  assert.equal((open as unknown as { n: number }[])[0]!.n, 0);
  const active = await db.execute(sql`select count(*)::int as n from devices where user_id = ${id} and status <> 'revoked'`);
  assert.equal((active as unknown as { n: number }[])[0]!.n, 0);
  assert.deepEqual(await change.revertEmailChange(db, c.revertToken, at(5)), { ok: false, reason: "invalid" });
  assert.equal(await change.previousOwnerOf(db, "sol@correo.com"), null, "an undone change links nothing");

  // The link stops working after ACCESS.emailChangeRevertDays.
  const s2 = await change.startEmailChange(db, id, "sol2@correo.com", at(10));
  assert.ok(s2.ok);
  const c2 = await change.confirmEmailChange(db, id, s2.code, at(11));
  assert.ok(c2.ok);
  assert.deepEqual(await change.revertEmailChange(db, c2.revertToken, at(11 + (ACCESS.emailChangeRevertDays + 1) * 1440)), { ok: false, reason: "invalid" });
});

test("security history: the person's devices and what happened, in plain words", { skip: !url }, async () => {
  const id = await user("mar@correo.com");
  const signed = await signInDevice(db, { userId: id, deviceCookie: null, label: "Safari en iPhone", now: T0 });
  const s = await change.startEmailChange(db, id, "mar2@correo.com", at(1));
  assert.ok(s.ok);
  await change.confirmEmailChange(db, id, s.code, at(2));
  const view = await securityOverview(db, id, signed.deviceId);
  assert.deepEqual(view.devices.map((d) => [d.label, d.current]), [["Safari en iPhone", true]]);
  const whats = view.activity.map((e) => e.what);
  assert.ok(whats.includes("Entraste a tu cuenta"));
  assert.ok(whats.includes("Cambiaste tu correo"));
  const changed = view.activity.find((e) => e.what === "Cambiaste tu correo")!;
  assert.equal(changed.detail, "ma•••@correo.com → ma•••@correo.com");
  assert.ok(!JSON.stringify(view).includes("mar2@correo.com"), "the history never shows full addresses");
});

test("Hotmart notices with the old purchase email reach the account that moved to a new one", { skip: !url }, async () => {
  const raw = JSON.parse(readFileSync(new URL("../fixtures/hotmart/purchase.json", import.meta.url), "utf8"));
  const deliver = async (event: string, eventId: string) => {
    const r = structuredClone(raw);
    r.event = event;
    r.id = eventId;
    const parsed = parseHotmartEvent(r);
    assert.ok(parsed.ok);
    const rowId = await storeEvent(db, parsed.event, "sandbox");
    return processStoredEvent(db, rowId!, "sandbox", T0, async () => undefined);
  };
  assert.equal(await deliver("PURCHASE_APPROVED", "acc-1"), "processed");
  const [buyer] = await db.select().from(schema.users).where(sql`lower(${schema.users.email}) = 'buyer@email.com'`);
  const s = await change.startEmailChange(db, buyer!.id, "nuevo@correo.com", T0);
  assert.ok(s.ok);
  assert.ok((await change.confirmEmailChange(db, buyer!.id, s.code, at(1))).ok);
  assert.equal(await deliver("PURCHASE_COMPLETE", "acc-2"), "processed");
  const all = await db.select().from(schema.users).where(sql`lower(${schema.users.email}) in ('buyer@email.com', 'nuevo@correo.com')`);
  assert.deepEqual(all.map((u) => u.id), [buyer!.id], "no second account for the old address");
});
