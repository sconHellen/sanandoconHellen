import { test } from "node:test";
import assert from "node:assert/strict";
import { daysLeft, dueDate, uploadExtension, validateBrief } from "../../lib/custom-meditation/validate.ts";
import { matchHotmart } from "../../config/plans.ts";
import { customBriefNoticeEmail, customOrderEmail, customReadyEmail } from "../../lib/email/templates.ts";

test("brief validation: trims, limits and asks for enough text", () => {
  assert.deepEqual(validateBrief({ callName: "  Ana  María ", intention: "  Quiero soltar el miedo al cambio.\r\n\n\n\nY dormir mejor. " }), {
    ok: true,
    value: { callName: "Ana María", intention: "Quiero soltar el miedo al cambio.\n\nY dormir mejor." },
  });
  assert.equal(validateBrief({ callName: "", intention: "x".repeat(30) }).ok, false);
  assert.equal(validateBrief({ callName: "Ana", intention: "corto" }).ok, false);
  assert.equal(validateBrief({ callName: "Ana", intention: "x".repeat(2001) }).ok, false);
  assert.equal(validateBrief({ callName: "A".repeat(61), intention: "x".repeat(30) }).ok, false);
  assert.equal(validateBrief({ callName: null, intention: undefined }).ok, false);
});

test("deadline: 8 days after the brief; days left rounds up", () => {
  const at = new Date("2026-12-07T10:00:00Z");
  assert.equal(dueDate(at).toISOString(), "2026-12-15T10:00:00.000Z");
  assert.equal(daysLeft(dueDate(at), at), 8);
  assert.equal(daysLeft(dueDate(at), new Date("2026-12-15T09:00:00Z")), 1);
  assert.equal(daysLeft(dueDate(at), new Date("2026-12-16T11:00:00Z")), -1);
});

test("only audio formats can be uploaded", () => {
  assert.equal(uploadExtension("Meditación Ana.MP3"), "mp3");
  assert.equal(uploadExtension("voz.m4a"), "m4a");
  assert.equal(uploadExtension("voz.wav"), "wav");
  assert.equal(uploadExtension("virus.exe"), null);
  assert.equal(uploadExtension("sin-extension"), null);
});

test("the production product id is recognised as the personalised meditation", () => {
  assert.deepEqual(matchHotmart({ productId: 9180377, offerCode: "cualquiera", planId: null }, "production"), { kind: "service", key: "custom_meditation" });
});

test("emails escape what the person wrote and carry the links", () => {
  const order = customOrderEmail({ name: "<b>Ana</b>", url: "https://x.test/acceso/confirmar?token=a", loginUrl: "https://x.test/acceso/entrar", dueDays: 8 });
  assert.ok(order.html.includes("&lt;b&gt;Ana&lt;/b&gt;"));
  assert.ok(order.text.includes("https://x.test/acceso/confirmar?token=a"));
  assert.ok(order.text.includes("8 días"));
  assert.ok(customReadyEmail({ name: null, url: "https://x.test/miembros#personalizada" }).text.includes("/miembros#personalizada"));
  assert.match(customBriefNoticeEmail({ crisis: true, url: "u", dueAt: new Date() }).subject, /PRIORIDAD/);
});
