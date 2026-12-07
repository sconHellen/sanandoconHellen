/**
 * Personalised meditation against a real PostgreSQL (TEST_DATABASE_URL; skipped without it):
 * purchase → one email → brief (once, own order only) → delivery → only the owner can play it,
 * and a refund closes it.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import { eq, sql } from "drizzle-orm";
import postgres from "postgres";
import * as schema from "../../db/schema.ts";
import { SERVICES } from "../../config/plans.ts";
import { parseHotmartEvent } from "../../lib/hotmart/events.ts";
import { processStoredEvent, storeEvent, type Db } from "../../lib/hotmart/repo.ts";
import { adminCustomList, deliver, deliveredKeyFor, hasCustomOrder, memberCustomOrders, pendingCustomCount, submitBrief, uploadKey } from "../../lib/custom-meditation/service.ts";
import { ruleModerator } from "../../lib/moderation/index.ts";
import { customMediaKeys, erasePerson } from "../../lib/admin/ops.ts";

const url = process.env.TEST_DATABASE_URL;
const fixture = JSON.parse(readFileSync(new URL("../fixtures/hotmart/purchase.json", import.meta.url), "utf8"));
let client: ReturnType<typeof postgres>;
let db: Db;

SERVICES.custom_meditation.hotmart.sandbox = { productId: "7770001", planId: "", offerCode: "", checkoutUrl: "" };

const approvedOrders: string[] = [];
const hook = async (_users: string[], orders: string[] = []) => {
  approvedOrders.push(...orders);
};

const purchase = (event: string, id: string, email = "compradora@prueba.test", transaction = "HP-CUSTOM-1") => {
  const raw = structuredClone(fixture);
  raw.event = event;
  raw.id = id;
  raw.data.product.id = 7770001;
  raw.data.purchase.offer.code = "sin-codigo";
  raw.data.purchase.transaction = transaction;
  raw.data.buyer.email = email;
  if (raw.data.subscription?.plan) raw.data.subscription.plan.id = 1;
  return raw;
};

async function send(raw: Record<string, unknown>) {
  const parsed = parseHotmartEvent(raw);
  assert.ok(parsed.ok);
  const rowId = await storeEvent(db, parsed.event, "sandbox");
  assert.ok(rowId);
  return processStoredEvent(db, rowId, "sandbox", new Date(), hook);
}

const userOf = async (email: string) => (await db.select().from(schema.users).where(eq(schema.users.email, email)))[0]!;
const allow = ruleModerator.check("Quiero soltar la ansiedad del trabajo", "free_text");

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

test("approved purchase → order and ONE email, even when PURCHASE_COMPLETE follows", { skip: !url }, async () => {
  assert.equal(await send(purchase("PURCHASE_APPROVED", "c-1")), "processed");
  assert.equal(await send(purchase("PURCHASE_COMPLETE", "c-2")), "processed");
  const [order] = await db.select().from(schema.orders);
  assert.equal(order?.serviceKey, "custom_meditation");
  assert.equal(order?.status, "approved");
  assert.deepEqual(approvedOrders, [order!.id]);
  const user = await userOf("compradora@prueba.test");
  assert.equal(await hasCustomOrder(db, user.id), true, "a buyer without a plan may sign in");
  const entitlements = await db.select().from(schema.entitlements).where(eq(schema.entitlements.userId, user.id));
  assert.equal(entitlements.length, 0, "buying the meditation does not open the catalogue");
});

test("the brief: only for one's own order, only once, deadline in 8 days", { skip: !url }, async () => {
  const user = await userOf("compradora@prueba.test");
  const [order] = await db.select().from(schema.orders);
  await send(purchase("PURCHASE_APPROVED", "c-3", "otra@prueba.test", "HP-CUSTOM-2"));
  const other = await userOf("otra@prueba.test");

  const now = new Date("2026-12-07T10:00:00Z");
  const stolen = await submitBrief(db, { userId: other.id, orderId: order!.id, callName: "X", intention: "No es mío", moderation: allow }, now);
  assert.deepEqual(stolen, { ok: false, reason: "not_found" });

  const ok = await submitBrief(db, { userId: user.id, orderId: order!.id, callName: "Ana", intention: "Quiero soltar la ansiedad del trabajo", moderation: allow }, now);
  assert.ok(ok.ok);
  const again = await submitBrief(db, { userId: user.id, orderId: order!.id, callName: "Ana", intention: "Otra vez", moderation: allow }, now);
  assert.deepEqual(again, { ok: false, reason: "already_sent" });

  const [mine] = await memberCustomOrders(db, user.id);
  assert.equal(mine?.brief?.dueAt.toISOString(), "2026-12-15T10:00:00.000Z");
  assert.equal(await pendingCustomCount(db), 1);
});

test("crisis briefs go first in Hellen's list", { skip: !url }, async () => {
  const other = await userOf("otra@prueba.test");
  const [order] = await db.select().from(schema.orders).where(eq(schema.orders.userId, other.id));
  const crisis = ruleModerator.check("A veces pienso en quitarme la vida", "free_text");
  assert.equal(crisis.verdict, "flag_crisis");
  const r = await submitBrief(db, { userId: other.id, orderId: order!.id, callName: "Luz", intention: "A veces pienso en quitarme la vida", moderation: crisis }, new Date());
  assert.ok(r.ok && r.crisis);
  const list = await adminCustomList(db);
  assert.equal(list[0]?.email, "otra@prueba.test");
  assert.equal(list[0]?.brief?.crisis, true);
});

test("delivery: only the owner gets the file, and a refund takes it away", { skip: !url }, async () => {
  const user = await userOf("compradora@prueba.test");
  const other = await userOf("otra@prueba.test");
  const [mine] = await memberCustomOrders(db, user.id);
  const id = mine!.brief!.id;
  assert.equal(await deliver(db, id, "personalizadas/otra-cosa/x.mp3", user.id, new Date()), false, "the key must belong to this meditation");
  const key = uploadKey(id, "mp3", "abc");
  assert.equal(await deliver(db, id, key, user.id, new Date()), true);
  assert.equal(await deliveredKeyFor(db, user.id, id), key);
  assert.equal(await deliveredKeyFor(db, other.id, id), null);

  await send(purchase("PURCHASE_REFUNDED", "c-4"));
  assert.equal(await deliveredKeyFor(db, user.id, id), null);
  assert.equal(await hasCustomOrder(db, user.id), false);
});

test("erasure wipes the text and returns the audio files to delete", { skip: !url }, async () => {
  const user = await userOf("compradora@prueba.test");
  const [admin] = await db.insert(schema.users).values({ email: "admin@prueba.test", isAdmin: true }).returning();
  assert.deepEqual((await customMediaKeys(db, user.id)).length, 1);
  assert.equal(await erasePerson(db, admin!.id, user.id, new Date()), true);
  const [row] = await db.select().from(schema.customMeditations).where(eq(schema.customMeditations.userId, user.id));
  assert.equal(row?.intention, "");
  assert.equal(row?.mediaKey, null);
});
