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

test("Premium monthly: one per month, an unused month is not carried over", () => {
  const now = d("2026-05-20T00:00:00Z"); // third cycle (10 May → 10 Jun), nothing asked before
  const a = premiumAllowance({ period: "monthly", startedAt }, [], now);
  assert.equal(iso(a.cycleStart), "2026-05-10T09:00:00.000Z");
  assert.equal(iso(a.nextCycle), "2026-06-10T09:00:00.000Z");
  assert.equal(a.canRequest, true);
  assert.equal(a.yearly, null);
  const used = premiumAllowance({ period: "monthly", startedAt }, [a.cycleStart], now);
  assert.equal(used.usedThisCycle, true);
  assert.equal(used.canRequest, false);
});

test("Premium yearly: counter of 12 per subscription year, one per month", () => {
  const used = [0, 1, 2].map((k) => addMonths(startedAt, k));
  const a = premiumAllowance({ period: "yearly", startedAt }, used, d("2026-06-15T00:00:00Z"));
  assert.deepEqual({ used: a.yearly?.used, total: a.yearly?.total, left: a.yearly?.left }, { used: 3, total: 12, left: 9 });
  assert.equal(iso(a.yearly!.renewsAt), "2027-03-10T09:00:00.000Z");
  assert.equal(a.canRequest, true);
});

test("Premium yearly: the counter starts again in the second year", () => {
  const used = Array.from({ length: 12 }, (_, k) => addMonths(startedAt, k));
  const a = premiumAllowance({ period: "yearly", startedAt }, used, d("2027-03-11T00:00:00Z"));
  assert.equal(a.yearly?.used, 0);
  assert.equal(a.yearly?.left, 12);
  assert.equal(a.canRequest, true);
});
