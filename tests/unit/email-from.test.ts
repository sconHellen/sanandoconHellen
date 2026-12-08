import { test } from "node:test";
import assert from "node:assert/strict";
import { senderFrom } from "../../lib/email/from.ts";

test("the sender always shows as «Sanando con Hellen», never as a bare «hola»", () => {
  assert.equal(senderFrom(undefined), "Sanando con Hellen <hola@sanandoconhellen.com>");
  assert.equal(senderFrom("  "), "Sanando con Hellen <hola@sanandoconhellen.com>");
  assert.equal(senderFrom("hola@sanandoconhellen.com"), "Sanando con Hellen <hola@sanandoconhellen.com>");
  assert.equal(senderFrom("<hola@sanandoconhellen.com>"), "Sanando con Hellen <hola@sanandoconhellen.com>");
  assert.equal(senderFrom("Hellen · Sanando con Hellen <hola@sanandoconhellen.com>"), "Hellen · Sanando con Hellen <hola@sanandoconhellen.com>");
  assert.equal(senderFrom('"Sanando con Hellen" <hola@sanandoconhellen.com>'), "Sanando con Hellen <hola@sanandoconhellen.com>");
});
