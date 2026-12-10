/**
 * Hotmart integration against a real PostgreSQL (run: TEST_DATABASE_URL=... npm run test:integration).
 * Skipped when TEST_DATABASE_URL is not set. Uses the official sample payloads.
 * Phase 3 acceptance: "a sandbox test purchase creates the user and a refund revokes it".
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import { eq, sql } from "drizzle-orm";
import postgres from "postgres";
import * as schema from "../../db/schema.ts";
import { PLANS, SERVICES } from "../../config/plans.ts";
import { parseHotmartEvent } from "../../lib/hotmart/events.ts";
import { processStoredEvent, reprocessPending, storeEvent, type Db } from "../../lib/hotmart/repo.ts";

const url = process.env.TEST_DATABASE_URL;
const fixture = (name: string) => JSON.parse(readFileSync(new URL(`../fixtures/hotmart/${name}.json`, import.meta.url), "utf8"));
let client: ReturnType<typeof postgres>;
let db: Db;

PLANS.premium_monthly.hotmart.sandbox = { productId: "213344", planId: "711459", offerCode: "n82b9jqz", checkoutUrl: "" };
PLANS.basic_monthly.hotmart.sandbox = { productId: "4116023", planId: "707635", offerCode: "py01ycdp", checkoutUrl: "" };
SERVICES.one_on_one.hotmart.sandbox = { productId: "999001", planId: "", offerCode: "sesion11", checkoutUrl: "" };

// Users whose access started, as reported to the activation hook (welcome emails).
const activations: string[] = [];
const hook = async (ids: string[]) => {
  activations.push(...ids);
};

async function deliver(raw: Record<string, unknown>, now = new Date()) {
  const parsed = parseHotmartEvent(raw);
  assert.ok(parsed.ok);
  const rowId = await storeEvent(db, parsed.event, "sandbox");
  if (!rowId) return "duplicate" as const;
  return processStoredEvent(db, rowId, "sandbox", now, hook);
}
const purchase = (event: string, id: string, patch?: (d: any) => void) => {
  const raw = fixture("purchase");
  raw.event = event;
  raw.id = id;
  patch?.(raw.data);
  return raw;
};
const entitlementsOf = async (email: string) =>
  [...(await db.execute(sql`select e.key, e.expires_at from entitlements e join users u on u.id = e.user_id where lower(u.email) = ${email} order by e.key`))] as unknown as { key: string; expires_at: Date | null }[];
const subscriptionOf = async (code: string) => (await db.select().from(schema.subscriptions).where(eq(schema.subscriptions.hotmartSubscriberCode, code)))[0];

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

test("purchase approved → user, active subscription and premium entitlements", { skip: !url }, async () => {
  assert.equal(await deliver(purchase("PURCHASE_APPROVED", "evt-1")), "processed");
  const users = await db.select().from(schema.users);
  assert.equal(users.length, 1);
  assert.equal(users[0]!.email, "buyer@email.com");
  const sub = await subscriptionOf("12133421");
  assert.equal(sub?.status, "active");
  assert.equal(sub?.planKey, "premium_monthly");
  const keys = (await entitlementsOf("buyer@email.com")).map((r) => r.key);
  assert.deepEqual(keys, ["breathing", "catalog", "community", "custom_meditation", "sounds"]);
  assert.deepEqual(activations, [users[0]!.id], "the new buyer gets a welcome link");
});

test("the same event twice is stored and applied once", { skip: !url }, async () => {
  assert.equal(await deliver(purchase("PURCHASE_APPROVED", "evt-1")), "duplicate");
  assert.equal(activations.length, 1, "no second welcome email");
  const count = await db.select().from(schema.hotmartEvents).where(eq(schema.hotmartEvents.hotmartEventId, "evt-1"));
  assert.equal(count.length, 1);
});

test("refund → access revoked immediately and sessions closed", { skip: !url }, async () => {
  const [u] = await db.select().from(schema.users);
  const [device] = await db.insert(schema.devices).values({ userId: u!.id, label: "Chrome en Windows" }).returning();
  await db.insert(schema.sessions).values({ userId: u!.id, deviceId: device!.id, tokenHash: "h1", expiresAt: new Date(Date.now() + 86400000) });

  assert.equal(await deliver(purchase("PURCHASE_REFUNDED", "evt-2")), "processed");
  assert.equal((await subscriptionOf("12133421"))?.status, "revoked");
  assert.deepEqual(await entitlementsOf("buyer@email.com"), []);
  const [s] = await db.select().from(schema.sessions);
  assert.ok(s!.revokedAt, "session revoked");
});

test("late payment keeps access during the grace period, then the slip expiring ends it", { skip: !url }, async () => {
  const now = new Date("2026-11-29T12:00:00Z");
  await deliver(purchase("PURCHASE_APPROVED", "evt-3", (d) => (d.subscription.subscriber.code = "SUB-LATE")), now);
  await deliver(purchase("PURCHASE_DELAYED", "evt-4", (d) => (d.subscription.subscriber.code = "SUB-LATE")), now);
  const sub = await subscriptionOf("SUB-LATE");
  assert.equal(sub?.status, "past_due");
  assert.equal(sub?.graceUntil?.toISOString(), "2026-12-04T12:00:00.000Z");
  const ents = await entitlementsOf("buyer@email.com");
  assert.ok(ents.length > 0 && ents.every((e) => e.expires_at && new Date(e.expires_at).toISOString() === "2026-12-04T12:00:00.000Z"));
  await deliver(purchase("PURCHASE_EXPIRED", "evt-5", (d) => (d.subscription.subscriber.code = "SUB-LATE")), now);
  assert.equal((await subscriptionOf("SUB-LATE"))?.status, "expired");
});

test("cancellation keeps access until the end of the paid period", { skip: !url }, async () => {
  const now = new Date("2020-01-15T00:00:00Z"); // before the sample's date_next_charge (2020-02-02)
  await deliver(purchase("PURCHASE_APPROVED", "evt-6", (d) => (d.subscription.subscriber.code = "QO4THU04")), now);
  const cancel = fixture("subscription-cancellation");
  cancel.id = "evt-7";
  assert.equal(await deliver(cancel, now), "processed");
  const sub = await subscriptionOf("QO4THU04");
  assert.equal(sub?.status, "canceled");
  assert.equal(sub?.currentPeriodEnd?.getTime(), 1580667200000);
});

test("plan switch moves an existing subscription to the new plan", { skip: !url }, async () => {
  await deliver(purchase("PURCHASE_APPROVED", "evt-8", (d) => (d.subscription.subscriber.code = "AT3IV3RX")));
  const sw = fixture("switch-plan");
  sw.id = "evt-9";
  assert.equal(await deliver(sw), "processed");
  assert.equal((await subscriptionOf("AT3IV3RX"))?.planKey, "basic_monthly");
});

test("one-off service purchase creates an order; refund updates it", { skip: !url }, async () => {
  const svc = (event: string, id: string) =>
    purchase(event, id, (d) => {
      d.purchase.offer.code = "sesion11";
      d.purchase.transaction = "HP-SESSION-1";
    });
  await deliver(svc("PURCHASE_APPROVED", "evt-10"));
  await deliver(svc("PURCHASE_REFUNDED", "evt-11"));
  const [o] = await db.select().from(schema.orders);
  assert.equal(o?.serviceKey, "one_on_one");
  assert.equal(o?.status, "refunded");
});

test("unknown products are stored as ignored; failed events are retried by reprocessPending", { skip: !url }, async () => {
  assert.equal(await deliver(purchase("PURCHASE_APPROVED", "evt-12", (d) => ((d.purchase.offer.code = "otro"), (d.subscription.plan.id = 1)))), "ignored");
  // Simulate a stored event whose processing failed earlier.
  const raw = purchase("PURCHASE_APPROVED", "evt-13", (d) => (d.subscription.subscriber.code = "SUB-RETRY"));
  const parsed = parseHotmartEvent(raw);
  assert.ok(parsed.ok);
  const rowId = await storeEvent(db, parsed.event, "sandbox");
  await db.update(schema.hotmartEvents).set({ status: "failed", attempts: 1, lastError: "simulated" }).where(eq(schema.hotmartEvents.id, rowId!));
  const r = await reprocessPending(db, "sandbox");
  assert.equal(r.processed, 1);
  assert.equal((await subscriptionOf("SUB-RETRY"))?.status, "active");
});

test("stored payloads contain no address, document or payment data", { skip: !url }, async () => {
  const rows = await db.select({ payload: schema.hotmartEvents.payload }).from(schema.hotmartEvents);
  const all = JSON.stringify(rows);
  for (const s of ["Avenida Assis", "pix_code", "billet_barcode", "commissions", "checkout_phone"]) assert.ok(!all.includes(s), s);
});

test("daily job: retries, then creates a subscription that Hotmart has but we missed", { skip: !url }, async () => {
  const { runDailyJob } = await import("../../lib/hotmart/daily.ts");
  const responses = [
    () => new Response(JSON.stringify({ access_token: "T", expires_in: 1000 }), { status: 200 }),
    () =>
      new Response(
        JSON.stringify({
          items: [{ subscriber_code: "MISSED", status: "ACTIVE", date_next_charge: Date.UTC(2030, 0, 1), plan: { id: 711459 }, subscriber: { email: "perdida@correo.com", name: "Perdida" } }],
          page_info: {},
        }),
        { status: 200 },
      ),
  ];
  const fetchImpl = (async () => responses.shift()!()) as typeof fetch;
  activations.length = 0;
  const report = await runDailyJob(db, "sandbox", { clientId: "a", clientSecret: "b", basic: "c" }, new Date(), fetchImpl, hook);
  assert.ok("created" in report.reconcile && report.reconcile.created === 1, JSON.stringify(report));
  assert.equal((await subscriptionOf("MISSED"))?.status, "active");
  assert.ok((await entitlementsOf("perdida@correo.com")).length > 0);
  const [perdida] = await db.select().from(schema.users).where(eq(schema.users.email, "perdida@correo.com"));
  assert.ok(activations.includes(perdida!.id), "reconciled buyers also get the welcome link");
  const [log] = await db.select().from(schema.auditLog).where(eq(schema.auditLog.action, "hotmart_daily"));
  assert.ok(log);
});

test("checkout consent: the sck sent to Hotmart links the consent to the buyer, once", { skip: !url }, async () => {
  const { sckOf } = await import("../../lib/checkout/consent.ts");
  const [consent] = await db
    .insert(schema.checkoutConsents)
    .values({ item: "premium_yearly", checks: { age: true, health: true, terms: true, withdrawal: true }, versions: { terms: "0-draft" } })
    .returning();
  const withSck = (id: string, transaction: string, email: string) =>
    purchase("PURCHASE_APPROVED", id, (d) => {
      d.purchase.origin = { sck: sckOf(consent!.id) };
      d.purchase.transaction = transaction;
      d.buyer.email = email;
      d.subscription.subscriber.code = `SCK-${transaction}`;
    });
  assert.equal(await deliver(withSck("evt-sck-1", "HP-SCK-1", "consiente@prueba.test")), "processed");
  const [linked] = await db.select().from(schema.checkoutConsents).where(eq(schema.checkoutConsents.id, consent!.id));
  const [buyer] = await db.select().from(schema.users).where(eq(schema.users.email, "consiente@prueba.test"));
  assert.equal(linked?.userId, buyer!.id);
  assert.equal(linked?.hotmartTransaction, "HP-SCK-1");
  assert.ok(linked?.linkedAt);

  // A second purchase that reuses the same sck cannot take the consent over.
  assert.equal(await deliver(withSck("evt-sck-2", "HP-SCK-2", "otra-sck@prueba.test")), "processed");
  const [still] = await db.select().from(schema.checkoutConsents).where(eq(schema.checkoutConsents.id, consent!.id));
  assert.equal(still?.userId, buyer!.id);
  assert.equal(still?.hotmartTransaction, "HP-SCK-1");
});
