import { test } from "node:test";
import assert from "node:assert/strict";
import { formsList } from "../../lib/account/forms.ts";
import { maskEmail } from "../../lib/account/email-change.ts";

const d = (s: string) => new Date(`2026-12-${s}T10:00:00Z`);
const brief = (id: string, day: string, delivered = false) => ({ id, callName: "Sol", intention: "Dormir mejor", answers: null, briefAt: d(day), dueAt: d(day), deliveredAt: delivered ? d(day) : null, crisis: false, scene: false, video: false });

test("forms: the ones to fill in first, each with its own link; sent ones newest first", () => {
  const rows = formsList(
    [
      { key: "o1-open", orderId: "o1", boughtAt: d("01"), pack: { size: 3, left: 2, expiresAt: d("30") }, brief: null },
      { key: "b1", orderId: "o1", boughtAt: d("01"), pack: { size: 3, left: 2, expiresAt: d("30") }, brief: brief("b1", "02", true) },
    ],
    [brief("p1", "05")],
    true,
  );
  assert.deepEqual(rows.map((r) => [r.href, r.status, r.source]), [
    ["/miembros/personalizada/premium", "to_fill", "premium"],
    ["/miembros/personalizada/o1", "to_fill", "pack"],
    ["/miembros/formulario/p1", "in_progress", "premium"],
    ["/miembros/formulario/b1", "ready", "pack"],
  ]);
});

test("forms: Premium adds no open form when nothing can be asked for now", () => {
  assert.equal(formsList([], [], false).length, 0);
});

test("masked email keeps it recognisable without showing it whole", () => {
  assert.equal(maskEmail("ana.perez@correo.com"), "an•••@correo.com");
  assert.equal(maskEmail("a@b.co"), "a•••@b.co");
});
