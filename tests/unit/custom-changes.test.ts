import { test } from "node:test";
import assert from "node:assert/strict";
import { changeTextError, changeWindow, replyBy } from "../../lib/custom-meditation/changes.ts";

const DAY = 86_400_000;
const t0 = new Date("2026-12-01T10:00:00Z");

test("a change can be asked before delivery, and for 15 days after it", () => {
  assert.deepEqual(changeWindow({ deliveredAt: null }, t0), { open: true, until: null });
  const w = changeWindow({ deliveredAt: t0 }, new Date(t0.getTime() + 14 * DAY));
  assert.equal(w.open, true);
  assert.equal(w.until?.getTime(), t0.getTime() + 15 * DAY);
  assert.equal(changeWindow({ deliveredAt: t0 }, new Date(t0.getTime() + 15 * DAY)).open, false);
});

test("Hellen answers within 5 days; the text must say something", () => {
  assert.equal(replyBy(t0).getTime(), t0.getTime() + 5 * DAY);
  assert.ok(changeTextError("   hola   "));
  assert.equal(changeTextError("Mi nombre es Luz María"), null);
  assert.ok(changeTextError("x".repeat(2001)));
});
