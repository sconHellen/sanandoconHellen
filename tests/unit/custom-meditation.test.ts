import { test } from "node:test";
import assert from "node:assert/strict";
import { daysLeft, dueDate, uploadExtension } from "../../lib/custom-meditation/validate.ts";
import { answerRows, validateAnswers } from "../../lib/custom-meditation/form.ts";
import { matchHotmart } from "../../config/plans.ts";
import { customBriefNoticeEmail, customOrderEmail, customReadyEmail } from "../../lib/email/templates.ts";

/** A complete, valid answer set for Hellen's form (as FormData would give it). */
export function fullAnswers(over: Record<string, string | string[] | null> = {}) {
  const base: Record<string, string | string[]> = {
    nombre: "  Ana  María ", trato: ["En femenino"], pais: "México", correo: "Ana@Correo.com",
    proposito: ["Amor propio"], vida: "  Estoy empezando de nuevo.\r\n\n\n\nCon miedo y con ganas. ", hoy: ["Miedo", "Cansancio"],
    despues: ["Con fuerza"], duracion: ["Unos 10 min"], momento: ["Antes de dormir"], exp: ["A veces"],
    lugar: ["Playa", "Bosque"], espiritual: ["Dios"], salud: ["No"], aviso: "on", datos: "on", frase: "Merezco descansar",
  };
  const all = { ...base, ...over };
  return {
    get: (k: string) => { const v = all[k]; return v === null || v === undefined ? null : Array.isArray(v) ? v[0] : v; },
    getAll: (k: string) => { const v = all[k]; return v === null || v === undefined ? [] : Array.isArray(v) ? v : [v]; },
  };
}

test("form: a complete answer set is cleaned, summarised and keeps every answer", () => {
  const f = fullAnswers();
  const r = validateAnswers(f.get, f.getAll);
  assert.ok(r.ok);
  assert.equal(r.callName, "Ana María");
  assert.equal(r.email, "ana@correo.com");
  assert.equal(r.answers.vida, "Estoy empezando de nuevo.\n\nCon miedo y con ganas.");
  assert.deepEqual(r.answers.hoy, ["Cansancio", "Miedo"]); // in the form's order
  assert.match(r.summary, /^Para: Amor propio\nEstoy empezando/);
  assert.match(r.freeText, /Merezco descansar/);
  assert.doesNotMatch(r.freeText, /ana@correo/);
  const rows = answerRows(r.answers);
  assert.deepEqual(rows[0], { section: "Sobre ti", label: "¿Cómo quieres que te llame?", value: "Ana María" });
  assert.ok(!rows.some((x) => x.label.startsWith("Entiendo")), "the consent boxes are not listed as answers");
});

test("form: required answers, valid options, one choice where only one is allowed, both boxes", () => {
  const bad = (over: Record<string, string | string[] | null>, field: string) => {
    const f = fullAnswers(over);
    const r = validateAnswers(f.get, f.getAll);
    assert.equal(r.ok, false, field);
    if (!r.ok) assert.equal(r.field, field);
  };
  bad({ nombre: " " }, "nombre");
  bad({ correo: "no-es-correo" }, "correo");
  bad({ trato: ["En femenino", "En masculino"] }, "trato");
  bad({ proposito: ["Algo inventado"] }, "proposito");
  bad({ hoy: null }, "hoy");
  bad({ vida: "corto" }, "vida");
  bad({ frase: "x".repeat(201) }, "frase");
  bad({ aviso: null }, "aviso");
  bad({ datos: "off" }, "datos");
  // Optional answers may be left empty.
  const f = fullAnswers({ frase: null, pron: "", evitar: null });
  assert.ok(validateAnswers(f.get, f.getAll).ok);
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
  assert.deepEqual(matchHotmart({ productId: 9180377, offerCode: "2e926qgs", planId: null }, "production"), { kind: "service", key: "custom_meditation" });
});

test("the pack of 3 is the offer bbvtuzdt of the same product", () => {
  assert.deepEqual(matchHotmart({ productId: 9180377, offerCode: "bbvtuzdt", planId: null }, "production"), { kind: "service", key: "custom_pack" });
  assert.equal(matchHotmart({ productId: 9180377, offerCode: "bbvtuzdt", planId: null }, "sandbox"), null);
});

test("emails escape what the person wrote and carry the links", () => {
  const order = customOrderEmail({ name: "<b>Ana</b>", url: "https://x.test/acceso/confirmar?token=a", loginUrl: "https://x.test/acceso/entrar", dueDays: 8 });
  assert.ok(order.html.includes("&lt;b&gt;Ana&lt;/b&gt;"));
  assert.ok(order.text.includes("https://x.test/acceso/confirmar?token=a"));
  assert.ok(order.text.includes("8 días"));
  assert.ok(customReadyEmail({ name: null, url: "https://x.test/miembros#personalizada" }).text.includes("/miembros#personalizada"));
  assert.match(customBriefNoticeEmail({ crisis: true, url: "u", dueAt: new Date() }).subject, /PRIORIDAD/);
});
