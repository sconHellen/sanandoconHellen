/** Members' catalogue mirror and server-side listening progress. */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import { sql } from "drizzle-orm";
import postgres from "postgres";
import * as schema from "../../db/schema.ts";
import type { Db } from "../../db/types.ts";
import { ensureCatalog, progressFor, resetCatalogSync, resumeCandidate, saveProgress } from "../../lib/members/catalog.ts";

const url = process.env.TEST_DATABASE_URL;
let client: ReturnType<typeof postgres>;
let db: Db;
let userId = "";
const T0 = new Date("2026-12-02T10:00:00Z");
const at = (m: number) => new Date(T0.getTime() + m * 60_000);
const SOURCE = [
  { id: "piedra", title: "Soltar un dolor muy grande", group: "Sanar", seconds: 724.77, description: "x", free: false, order: 0 },
  { id: "gratitud", title: "Gratitud antes de abrir los ojos", group: "Mañanas cortas", seconds: 420, description: "y", free: true, order: 1 },
];

before(async () => {
  if (!url) return;
  client = postgres(url, { max: 2, onnotice: () => undefined });
  db = drizzle(client, { schema });
  await db.execute(sql`drop schema if exists public cascade; drop schema if exists drizzle cascade; create schema public`);
  await migrate(db, { migrationsFolder: "db/migrations" });
  const [u] = await db.insert(schema.users).values({ email: "oyente@correo.com" }).returning();
  userId = u!.id;
});
after(async () => {
  if (client) await client.end();
});

test("catalogue mirror: idempotent, updates titles, free gift has no minimum plan", { skip: !url }, async () => {
  resetCatalogSync();
  await ensureCatalog(db, SOURCE);
  resetCatalogSync();
  await ensureCatalog(db, [{ ...SOURCE[0]!, title: "Nuevo título" }, SOURCE[1]!]);
  const rows = await db.select().from(schema.meditations).orderBy(schema.meditations.sortOrder);
  assert.equal(rows.length, 2);
  assert.equal(rows[0]!.title, "Nuevo título");
  assert.equal(rows[0]!.durationSeconds, 725);
  assert.equal(rows[1]!.availability, "free");
  assert.equal(rows[1]!.minTier, null);
});

test("progress: saved on the server, resume picks the latest unfinished one, 95% counts as finished", { skip: !url }, async () => {
  assert.equal(await saveProgress(db, userId, "no-existe", 10, false, T0), false);
  assert.equal(await resumeCandidate(db, userId), null);

  await saveProgress(db, userId, "piedra", 120.6, false, at(1));
  await saveProgress(db, userId, "gratitud", 5, false, at(2)); // too short to offer resuming
  assert.deepEqual(await resumeCandidate(db, userId), { id: "piedra", position: 121, seconds: 725 });

  await saveProgress(db, userId, "piedra", 700, false, at(3)); // ≥ 95 %
  const p = await progressFor(db, userId);
  assert.equal(p.get("piedra")?.completed, true);
  assert.equal(p.get("piedra")?.position, 0);
  assert.equal(await resumeCandidate(db, userId), null, "finished ones are not offered");

  await saveProgress(db, userId, "gratitud", 9999, false, at(4));
  assert.equal((await progressFor(db, userId)).get("gratitud")?.completed, true, "positions are clamped to the length");
});

test("Cancelar mi plan: Hotmart stops the renewal, access stays until the paid period ends", { skip: !url }, async () => {
  const { cancelPlan } = await import("../../lib/members/cancel.ts");
  const { currentPlan } = await import("../../lib/members/plan.ts");
  const { eq } = await import("drizzle-orm");
  const [u] = await db.insert(schema.users).values({ email: "cancela@prueba.test" }).returning();
  const [other] = await db.insert(schema.users).values({ email: "otra-cancela@prueba.test" }).returning();
  const periodEnd = new Date("2026-12-20T00:00:00Z");
  const [sub] = await db
    .insert(schema.subscriptions)
    .values({ userId: u!.id, planKey: "basic_monthly", tier: "basic", period: "monthly", status: "active", hotmartSubscriberCode: "CANCEL-1", currentPeriodEnd: periodEnd })
    .returning();
  const calls: string[][] = [];
  const nextCharge = new Date("2026-12-21T12:00:00Z");
  const hotmart = async (codes: string[]) => {
    calls.push(codes);
    return { cancelled: codes.map((code) => ({ code, nextCharge })), failed: [] };
  };

  assert.equal((await currentPlan(db, u!.id, T0))?.cancellable, true);
  assert.deepEqual(await cancelPlan(db, other!.id, sub!.id, hotmart, T0), { ok: false, reason: "not_found" }, "only one's own plan");
  assert.equal(calls.length, 0);

  const failing = async (codes: string[]) => ({ cancelled: [], failed: codes.map((code) => ({ code, error: "SUBSCRIPTION_ALREADY_CANCELED_OR_OVERDUE" })) });
  assert.deepEqual(await cancelPlan(db, u!.id, sub!.id, failing, T0), { ok: false, reason: "hotmart" }, "nothing changes if Hotmart refuses");
  assert.equal((await db.select().from(schema.subscriptions).where(eq(schema.subscriptions.id, sub!.id)))[0]?.status, "active");

  assert.deepEqual(await cancelPlan(db, u!.id, sub!.id, hotmart, T0), { ok: true, until: nextCharge });
  assert.deepEqual(calls, [["CANCEL-1"]]);
  const plan = await currentPlan(db, u!.id, T0);
  assert.equal(plan?.status, "canceled");
  assert.equal(plan?.until?.toISOString(), nextCharge.toISOString(), "access until the end of the paid period");
  assert.equal(plan?.cancellable, false);
  const ents = await db.select().from(schema.entitlements).where(eq(schema.entitlements.userId, u!.id));
  assert.ok(ents.length > 0, "the catalogue stays open meanwhile");
  assert.deepEqual(await cancelPlan(db, u!.id, sub!.id, hotmart, T0), { ok: false, reason: "not_cancellable" }, "only once");
  const audit = await db.select().from(schema.auditLog).where(eq(schema.auditLog.action, "plan_canceled_by_member"));
  assert.equal(audit.length, 1);

  const [courtesy] = await db
    .insert(schema.subscriptions)
    .values({ userId: other!.id, planKey: "basic_yearly", tier: "basic", period: "yearly", status: "active", hotmartSubscriberCode: "cortesia:abc" })
    .returning();
  assert.deepEqual(await cancelPlan(db, other!.id, courtesy!.id, hotmart, T0), { ok: false, reason: "not_cancellable" }, "courtesy access is not a Hotmart plan");
});
