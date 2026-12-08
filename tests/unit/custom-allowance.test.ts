import { test } from "node:test";
import assert from "node:assert/strict";
import { addMonths, cycleIndex, premiumAllowance } from "../../lib/custom-meditation/allowance.ts";

const d = (s: string) => new Date(s);
const iso = (x: Date) => x.toISOString();

test("addMonths keeps the day and clamps at month end", () => {
  assert.equal(iso(addMonths(d("2026-01-15T10:00:00Z"), 1)), "2026-02-15T10:00:00.000Z");
  assert.equal(iso(addMonths(d("2026-01-31T10:00:00Z"), 1)), "2026-02-28T10:00:00.000Z");
  assert.equal(iso(addMonths(d("2026-12-10T00:00:00Z"), 12)), "2027-12-10T00:00:00.000Z");
});

test("cycleIndex counts whole months from the start", () => {
  const start = d("2026-01-31T12:00:00Z");
  assert.equal(cycleIndex(start, d("2026-01-31T12:00:00Z")), 0);
  assert.equal(cycleIndex(start, d("2026-02-28T11:59:59Z")), 0);
  assert.equal(cycleIndex(start, d("2026-02-28T12:00:00Z")), 1);
  assert.equal(cycleIndex(start, d("2026-03-31T12:00:00Z")), 2);
  assert.equal(cycleIndex(start, d("2025-12-01T00:00:00Z")), 0);
});

const startedAt = d("2026-03-10T09:00:00Z");

const at = (x: Date) => ({ cycleStart: x, briefAt: x });
const days = (x: Date, n: number) => new Date(x.getTime() + n * 86_400_000);

test("Premium monthly: one per month, an unused month is not carried over", () => {
  const now = d("2026-05-20T00:00:00Z"); // third cycle (10 May → 10 Jun), nothing asked before
  const a = premiumAllowance({ period: "monthly", startedAt }, [], now);
  assert.equal(iso(a.cycleStart), "2026-05-10T09:00:00.000Z");
  assert.equal(iso(a.nextCycle), "2026-06-10T09:00:00.000Z");
  assert.equal(a.canRequest, true);
  assert.equal(a.yearly, null);
  const used = premiumAllowance({ period: "monthly", startedAt }, [{ cycleStart: a.cycleStart, briefAt: now }], now);
  assert.equal(used.usedThisCycle, true);
  assert.equal(used.canRequest, false);
});

test("Premium yearly: open from day one, then 15 days after each request", () => {
  const a = premiumAllowance({ period: "yearly", startedAt }, [], startedAt);
  assert.equal(a.canRequest, true);
  assert.equal(iso(a.cycleStart), iso(startedAt));
  const asked = d("2026-03-12T10:00:00Z");
  const b = premiumAllowance({ period: "yearly", startedAt }, [{ cycleStart: a.cycleStart, briefAt: asked }], d("2026-03-20T00:00:00Z"));
  assert.equal(b.canRequest, false);
  assert.equal(iso(b.nextCycle), iso(days(asked, 15)));
  assert.equal(b.yearly?.left, 11);
  const c = premiumAllowance({ period: "yearly", startedAt }, [{ cycleStart: a.cycleStart, briefAt: asked }], days(asked, 15));
  assert.equal(c.canRequest, true);
  assert.equal(iso(c.cycleStart), iso(days(asked, 15)), "two clicks at once share this key");
});

test("Premium yearly: 12 per year, then it waits for the renewal", () => {
  const used = Array.from({ length: 12 }, (_, k) => at(days(startedAt, k * 15)));
  const full = premiumAllowance({ period: "yearly", startedAt }, used, d("2026-12-01T00:00:00Z"));
  assert.equal(full.yearly?.left, 0);
  assert.equal(full.canRequest, false);
  assert.equal(iso(full.nextCycle), "2027-03-10T09:00:00.000Z");
  const renewed = premiumAllowance({ period: "yearly", startedAt }, used, d("2027-03-11T00:00:00Z"));
  assert.equal(renewed.yearly?.used, 0);
  assert.equal(renewed.yearly?.left, 12);
  assert.equal(renewed.canRequest, true);
});
