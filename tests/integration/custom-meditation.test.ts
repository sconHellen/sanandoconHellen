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
import { adminCustomList, customById, deliver, deliveredKeyFor, hasCustomOrder, memberCustomOrders, memberPremiumBriefs, pendingCustomCount, premiumCustomState, submitBrief, submitPremiumBrief, uploadKey } from "../../lib/custom-meditation/service.ts";
import { ruleModerator } from "../../lib/moderation/index.ts";
import { customMediaKeys, erasePerson } from "../../lib/admin/ops.ts";

const url = process.env.TEST_DATABASE_URL;
const fixture = JSON.parse(readFileSync(new URL("../fixtures/hotmart/purchase.json", import.meta.url), "utf8"));
let client: ReturnType<typeof postgres>;
let db: Db;

SERVICES.custom_meditation.hotmart.sandbox = { productId: "7770001", planId: "", offerCode: "", checkoutUrl: "" };
SERVICES.custom_pack.hotmart.sandbox = { productId: "7770002", planId: "", offerCode: "", checkoutUrl: "" };

const approvedOrders: string[] = [];
const hook = async (_users: string[], orders: string[] = []) => {
  approvedOrders.push(...orders);
};

const purchase = (event: string, id: string, email = "compradora@prueba.test", transaction = "HP-CUSTOM-1", productId = 7770001) => {
  const raw = structuredClone(fixture);
  raw.event = event;
  raw.id = id;
  raw.data.product.id = productId;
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

// ------------------------------------------------------------ included in Premium (2026-12-08)

async function subscriber(email: string, tier: "basic" | "premium", period: "monthly" | "yearly", startedAt: Date) {
  const [u] = await db.insert(schema.users).values({ email }).returning();
  const [s] = await db
    .insert(schema.subscriptions)
    .values({ userId: u!.id, planKey: `${tier}_${period}`, tier, period, status: "active", hotmartSubscriberCode: `SUB-${email}`, createdAt: startedAt })
    .returning();
  return { userId: u!.id, subscriptionId: s!.id };
}
const brief = (userId: string) => ({ userId, callName: "Sol", intention: "Quiero dormir mejor y soltar el día", moderation: allow });

test("Premium monthly: one per month, not carried over; Basic gets none", { skip: !url }, async () => {
  const start = new Date("2026-09-05T10:00:00Z");
  const p = await subscriber("premium-mes@prueba.test", "premium", "monthly", start);
  const b = await subscriber("basico@prueba.test", "basic", "monthly", start);

  assert.deepEqual(await submitPremiumBrief(db, brief(b.userId), new Date("2026-09-10T00:00:00Z")), { ok: false, reason: "not_premium" });
  assert.equal(await premiumCustomState(db, b.userId, new Date()), null);

  // Months 1 and 2 not used: in month 3 there is still only one.
  const m3 = new Date("2026-11-20T00:00:00Z");
  assert.ok((await submitPremiumBrief(db, brief(p.userId), m3)).ok);
  assert.deepEqual(await submitPremiumBrief(db, brief(p.userId), m3), { ok: false, reason: "already_sent" });
  const state = await premiumCustomState(db, p.userId, m3);
  assert.equal(state?.allowance.canRequest, false);
  assert.equal(state?.allowance.nextCycle.toISOString(), "2026-12-05T10:00:00.000Z");
  assert.ok((await submitPremiumBrief(db, brief(p.userId), new Date("2026-12-05T10:00:00Z"))).ok, "the next month opens a new one");
  assert.equal((await memberPremiumBriefs(db, p.userId)).length, 2);
});

test("Premium yearly: counter of 3, 15 days between requests; late payment waits", { skip: !url }, async () => {
  const start = new Date("2026-01-15T08:00:00Z");
  const y = await subscriber("premium-anual@prueba.test", "premium", "yearly", start);
  assert.ok((await submitPremiumBrief(db, brief(y.userId), new Date("2026-01-20T00:00:00Z"))).ok);
  assert.deepEqual(await submitPremiumBrief(db, brief(y.userId), new Date("2026-01-30T00:00:00Z")), { ok: false, reason: "already_sent" }, "only 10 days later");
  assert.ok((await submitPremiumBrief(db, brief(y.userId), new Date("2026-02-04T00:00:00Z"))).ok, "15 days later");
  const state = await premiumCustomState(db, y.userId, new Date("2026-02-10T00:00:00Z"));
  assert.equal(state?.allowance.yearly?.left, 1);
  assert.equal(state?.allowance.canRequest, false);

  await db.update(schema.subscriptions).set({ status: "past_due", graceUntil: new Date("2026-03-30T00:00:00Z") }).where(eq(schema.subscriptions.id, y.subscriptionId));
  assert.deepEqual(await submitPremiumBrief(db, brief(y.userId), new Date("2026-03-16T00:00:00Z")), { ok: false, reason: "waiting_payment" });
});

test("Premium meditations: in Hellen's list, private, kept after cancelling, gone after a refund", { skip: !url }, async () => {
  const start = new Date("2026-10-01T00:00:00Z");
  const p = await subscriber("premium-entrega@prueba.test", "premium", "monthly", start);
  const r = await submitPremiumBrief(db, brief(p.userId), new Date("2026-10-02T00:00:00Z"));
  assert.ok(r.ok);
  const row = (await adminCustomList(db)).find((x) => x.brief?.id === r.id);
  assert.equal(row?.source, "premium");
  assert.equal(row?.payOk, true);
  assert.equal((await customById(db, r.id))?.source, "premium");

  const key = uploadKey(r.id, "mp3", "p1");
  assert.equal(await deliver(db, r.id, key, p.userId, new Date()), true);
  assert.equal(await deliveredKeyFor(db, p.userId, r.id), key);
  const stranger = await userOf("otra@prueba.test");
  assert.equal(await deliveredKeyFor(db, stranger.id, r.id), null, "never shared with anyone else");

  await db.update(schema.subscriptions).set({ status: "expired" }).where(eq(schema.subscriptions.id, p.subscriptionId));
  assert.equal(await deliveredKeyFor(db, p.userId, r.id), key, "it stays theirs after the plan ends");
  assert.equal(await hasCustomOrder(db, p.userId), true);

  await db.update(schema.subscriptions).set({ status: "revoked" }).where(eq(schema.subscriptions.id, p.subscriptionId));
  assert.equal(await deliveredKeyFor(db, p.userId, r.id), null, "a refund takes it away");
  assert.equal((await customById(db, r.id))?.payOk, false);
});

test("monthly email: once per cycle, only when the month's meditation is open", { skip: !url }, async () => {
  const { sendCustomMonthOpen } = await import("../../lib/auth/mailer.ts");
  const mails: { to: string; subject: string; text: string; unsubscribe?: string }[] = [];
  const send = async (m: { to: string; subject: string; text: string; unsubscribe?: string }) => void mails.push(m);
  const p = await subscriber("premium-correo@prueba.test", "premium", "monthly", new Date("2026-08-03T09:00:00Z"));
  const mine = () => mails.filter((m) => m.to === "premium-correo@prueba.test");

  const day1 = new Date("2026-11-04T08:00:00Z");
  await sendCustomMonthOpen(db, send, "https://ejemplo.test", day1);
  assert.equal(mine().length, 1);
  assert.match(mine()[0]!.subject, /Ya puedes pedir tu meditación personalizada/);
  await sendCustomMonthOpen(db, send, "https://ejemplo.test", new Date("2026-11-05T08:00:00Z"));
  assert.equal(mine().length, 1, "not again in the same month");

  assert.ok((await submitPremiumBrief(db, brief(p.userId), new Date("2026-11-06T00:00:00Z"))).ok);
  await sendCustomMonthOpen(db, send, "https://ejemplo.test", new Date("2026-11-20T08:00:00Z"));
  assert.equal(mine().length, 1);

  await sendCustomMonthOpen(db, send, "https://ejemplo.test", new Date("2026-12-03T10:00:00Z"));
  assert.equal(mine().length, 2, "the next month opens a new one");

  // Optional email: a link to stop it in the body, and the one-click header for mail clients.
  const last = mine()[1]!;
  const page = last.text.match(/https:\/\/ejemplo\.test\/baja\/([\w-]{43})\?tipo=custom_month/);
  assert.ok(page, "unsubscribe link in the text");
  assert.equal(last.unsubscribe, `https://ejemplo.test/api/baja/${page[1]}?tipo=custom_month`);
  const { setOptional } = await import("../../lib/email/preferences.ts");
  assert.equal(await setOptional(db, page[1]!, "custom_month", true, new Date()), "premium-correo@prueba.test");
  await sendCustomMonthOpen(db, send, "https://ejemplo.test", new Date("2027-01-04T10:00:00Z"));
  assert.equal(mine().length, 2, "no more monthly notices after unsubscribing");
  await setOptional(db, page[1]!, "custom_month", false, new Date());
  await sendCustomMonthOpen(db, send, "https://ejemplo.test", new Date("2027-01-05T10:00:00Z"));
  assert.equal(mine().length, 3, "back on");
  assert.equal(await setOptional(db, "x".repeat(43), "custom_month", true, new Date()), null, "unknown token");
});

test("pack of 3: three briefs within a year of the purchase, then closed", { skip: !url }, async () => {
  approvedOrders.length = 0;
  assert.equal(await send(purchase("PURCHASE_APPROVED", "pk-1", "paquete@prueba.test", "HP-PACK-1", 7770002)), "processed");
  const user = await userOf("paquete@prueba.test");
  const [order] = await db.select().from(schema.orders).where(eq(schema.orders.userId, user.id));
  assert.equal(order?.serviceKey, "custom_pack");
  assert.deepEqual(approvedOrders, [order!.id], "the buyer gets the sign-in email");
  assert.equal(await hasCustomOrder(db, user.id), true);

  const bought = order!.createdAt;
  const at = (days: number) => new Date(bought.getTime() + days * 86_400_000);
  const open = async (now: Date) => (await memberCustomOrders(db, user.id, now)).filter((o) => !o.brief);
  assert.equal((await open(at(1)))[0]?.pack?.left, 3);

  for (const d of [1, 2, 3]) assert.ok((await submitBrief(db, { userId: user.id, orderId: order!.id, callName: "Sol", intention: `Pedido ${d}`, moderation: allow }, at(d))).ok);
  assert.deepEqual(await submitBrief(db, { userId: user.id, orderId: order!.id, callName: "Sol", intention: "Cuarta", moderation: allow }, at(4)), { ok: false, reason: "already_sent" });
  const mine = await memberCustomOrders(db, user.id, at(5));
  assert.equal(mine.filter((o) => o.brief).length, 3);
  assert.equal(mine.filter((o) => !o.brief).length, 0, "nothing left to ask for");
  const slots = await db.select({ slot: schema.customMeditations.orderSlot }).from(schema.customMeditations).where(eq(schema.customMeditations.orderId, order!.id));
  assert.deepEqual(slots.map((r) => r.slot).sort(), [1, 2, 3]);
  assert.equal((await adminCustomList(db)).filter((r) => r.userId === user.id).length, 3, "Hellen sees each one");
});

test("pack of 3: what is not asked for within the year expires", { skip: !url }, async () => {
  await send(purchase("PURCHASE_APPROVED", "pk-2", "paquete2@prueba.test", "HP-PACK-2", 7770002));
  const user = await userOf("paquete2@prueba.test");
  const [order] = await db.select().from(schema.orders).where(eq(schema.orders.userId, user.id));
  const later = new Date(order!.createdAt.getTime() + 370 * 86_400_000);
  assert.equal((await memberCustomOrders(db, user.id, later)).length, 0);
  assert.deepEqual(await submitBrief(db, { userId: user.id, orderId: order!.id, callName: "Sol", intention: "Tarde", moderation: allow }, later), { ok: false, reason: "expired" });
});

test("form reminder: once, after 3 days, only to buyers who have not sent anything", { skip: !url }, async () => {
  const { sendCustomFormReminders } = await import("../../lib/auth/mailer.ts");
  const mails: { to: string; subject: string; text: string }[] = [];
  const send = async (m: { to: string; subject: string; text: string }) => void mails.push(m);
  const now = new Date();
  const ago = (days: number) => new Date(now.getTime() - days * 86_400_000);
  const buy = async (email: string, serviceKey: string, createdAt: Date) => {
    const [u] = await db.insert(schema.users).values({ email }).returning();
    const [o] = await db.insert(schema.orders).values({ userId: u!.id, serviceKey, status: "approved", hotmartTransaction: `HP-REM-${email}`, createdAt }).returning();
    return { userId: u!.id, orderId: o!.id };
  };
  await buy("recordar@prueba.test", "custom_meditation", ago(4));
  await buy("recordar-paquete@prueba.test", "custom_pack", ago(5));
  await buy("reciente@prueba.test", "custom_meditation", ago(1));
  await buy("antigua@prueba.test", "custom_meditation", ago(45));
  const sent = await buy("ya-envio@prueba.test", "custom_meditation", ago(4));
  assert.ok((await submitBrief(db, { userId: sent.userId, orderId: sent.orderId, callName: "Ya", intention: "Listo", moderation: allow }, now)).ok);

  const first = await sendCustomFormReminders(db, send, "https://ejemplo.test", now);
  const to = mails.map((m) => m.to).sort();
  assert.deepEqual(to, ["recordar-paquete@prueba.test", "recordar@prueba.test"]);
  assert.deepEqual(first, { sent: 2, failed: 0 });
  assert.match(mails.find((m) => m.to === "recordar-paquete@prueba.test")!.text, /las meditaciones de tu paquete/);
  assert.match(mails[0]!.text, /https:\/\/ejemplo\.test\/acceso\/confirmar\?token=/);

  assert.deepEqual(await sendCustomFormReminders(db, send, "https://ejemplo.test", new Date(now.getTime() + 86_400_000)), { sent: 0, failed: 0 }, "only once");
});

test("answers are erased 6 months after delivery; the audio and name stay", { skip: !url }, async () => {
  const { eraseOldAnswers, ERASED_INTENTION } = await import("../../lib/custom-meditation/service.ts");
  const make = async (email: string, deliveredAt: Date | null) => {
    const [u] = await db.insert(schema.users).values({ email }).returning();
    const [o] = await db.insert(schema.orders).values({ userId: u!.id, serviceKey: "custom_meditation", status: "approved", hotmartTransaction: `HP-ERASE-${email}` }).returning();
    const r = await submitBrief(db, { userId: u!.id, orderId: o!.id, callName: "Mar", intention: "Me siento triste por mi mudanza", answers: { vida: "Me mudé" }, moderation: allow }, new Date("2026-01-01T10:00:00Z"));
    assert.ok(r.ok);
    const [row] = await db.select().from(schema.customMeditations).where(eq(schema.customMeditations.userId, u!.id));
    if (deliveredAt) await db.update(schema.customMeditations).set({ deliveredAt, mediaKey: uploadKey(row!.id, "mp3", "x") }).where(eq(schema.customMeditations.id, row!.id));
    return row!.id;
  };
  const now = new Date("2026-12-10T10:00:00Z");
  const old = await make("borrar-vieja@prueba.test", new Date("2026-06-01T10:00:00Z"));
  const recent = await make("borrar-reciente@prueba.test", new Date("2026-07-01T10:00:00Z"));
  const pending = await make("borrar-pendiente@prueba.test", null);

  assert.equal(await eraseOldAnswers(db, now), 1);
  const byId = async (id: string) => (await db.select().from(schema.customMeditations).where(eq(schema.customMeditations.id, id)))[0]!;
  const erased = await byId(old);
  assert.equal(erased.intention, ERASED_INTENTION);
  assert.equal(erased.answers, null);
  assert.equal(erased.callName, "Mar");
  assert.ok(erased.mediaKey, "the audio stays");
  assert.equal((await byId(recent)).intention, "Me siento triste por mi mudanza");
  assert.equal((await byId(pending)).intention, "Me siento triste por mi mudanza");
  assert.equal(await eraseOldAnswers(db, now), 0, "only once");
});

test("change requests: own meditation only, one open at a time, until 15 days after delivery", { skip: !url }, async () => {
  const ch = await import("../../lib/custom-meditation/changes.ts");
  const [u] = await db.insert(schema.users).values({ email: "cambio@prueba.test" }).returning();
  const [other] = await db.insert(schema.users).values({ email: "cambio-otra@prueba.test" }).returning();
  const [o] = await db.insert(schema.orders).values({ userId: u!.id, serviceKey: "custom_meditation", status: "approved", hotmartTransaction: "HP-CHANGE-1" }).returning();
  const t0 = new Date("2026-12-01T10:00:00Z");
  const day = (n: number) => new Date(t0.getTime() + n * 86_400_000);
  const r = await submitBrief(db, { userId: u!.id, orderId: o!.id, callName: "Luz", intention: "Quiero soltar el miedo", moderation: allow }, t0);
  assert.ok(r.ok);
  const id = r.id;
  const msg = (text: string) => ({ userId: u!.id, customId: id, message: text, moderation: ruleModerator.check(text, "free_text") });

  assert.equal((await ch.memberChangeState(db, other!.id, id, day(1))), null, "not someone else's meditation");
  assert.deepEqual(await ch.submitChange(db, { ...msg("Mi nombre es Luz María, no Luz"), userId: other!.id }, day(1)), { ok: false, reason: "not_found" });
  assert.deepEqual(await ch.submitChange(db, msg("corto"), day(1)), { ok: false, reason: "invalid" });

  const first = await ch.submitChange(db, msg("Mi nombre es Luz María, no Luz"), day(1));
  assert.ok(first.ok && !first.afterDelivery && first.callName === "Luz");
  assert.deepEqual(await ch.submitChange(db, msg("Y también quiero que hable del mar"), day(1)), { ok: false, reason: "pending" }, "one open at a time");
  const pending = await ch.memberChangeState(db, u!.id, id, day(2));
  assert.equal(pending?.status, "pending");
  assert.equal(ch.replyBy(day(1)).getTime(), day(6).getTime(), "Hellen answers within 5 days");
  assert.equal((await ch.openChanges(db)).filter((c) => c.customId === id).length, 1);

  const [admin] = await db.insert(schema.users).values({ email: "hellen-cambios@prueba.test", isAdmin: true }).returning();
  assert.equal(await ch.answerChange(db, admin!.id, first.ok ? first.id : "", day(3)), id);
  assert.equal(await ch.answerChange(db, admin!.id, first.ok ? first.id : "", day(3)), null, "only once");
  assert.equal((await ch.memberChangeState(db, u!.id, id, day(3)))?.status, "can");

  // Delivered: changes still possible for 15 days, then closed.
  await db.update(schema.customMeditations).set({ deliveredAt: day(5), mediaKey: uploadKey(id, "mp3", "x") }).where(eq(schema.customMeditations.id, id));
  const after = await ch.submitChange(db, msg("La música está un poco alta al final"), day(19));
  assert.ok(after.ok && after.afterDelivery);
  await ch.answerChange(db, admin!.id, after.ok ? after.id : "", day(19));
  const closed = await ch.submitChange(db, msg("Otra cosa más que quiero cambiar"), day(21));
  assert.deepEqual(closed, { ok: false, reason: "closed" });
  assert.equal((await ch.memberChangeState(db, u!.id, id, day(21)))?.status, "closed");

  // A refund closes it.
  const [o2] = await db.insert(schema.orders).values({ userId: u!.id, serviceKey: "custom_meditation", status: "approved", hotmartTransaction: "HP-CHANGE-2" }).returning();
  const r2 = await submitBrief(db, { userId: u!.id, orderId: o2!.id, callName: "Luz", intention: "Quiero dormir en paz", moderation: allow }, t0);
  assert.ok(r2.ok);
  await db.update(schema.orders).set({ status: "refunded" }).where(eq(schema.orders.id, o2!.id));
  assert.equal(await ch.memberChangeState(db, u!.id, r2.id, day(1)), null);

  // Erased with the form answers, 6 months after delivery.
  await (await import("../../lib/custom-meditation/service.ts")).eraseOldAnswers(db, new Date("2027-07-01T10:00:00Z"));
  const texts = (await ch.changesOf(db, id)).map((c) => c.message);
  assert.deepEqual(texts, [ch.ERASED_CHANGE, ch.ERASED_CHANGE]);
});
