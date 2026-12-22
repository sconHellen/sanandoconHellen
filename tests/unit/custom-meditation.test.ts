import { test } from "node:test";
import assert from "node:assert/strict";
import { daysLeft, dueDate, uploadExtension } from "../../lib/custom-meditation/validate.ts";
import { answerRows, validateAnswers } from "../../lib/custom-meditation/form.ts";
import { matchHotmart } from "../../config/plans.ts";
import { briefNoticeRecipients, briefPdf } from "../../lib/custom-meditation/notice.ts";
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
  const notice = customBriefNoticeEmail({ crisis: true, url: "https://x.test/admin/personalizadas/1", adminUrl: "https://x.test/admin", dueAt: new Date(), callName: "<Ana>", attached: true });
  assert.match(notice.subject, /PRIORIDAD/);
  assert.ok(notice.html.includes("&lt;Ana&gt;") && !notice.html.includes("<Ana>"));
  assert.ok(notice.text.includes("https://x.test/admin") && notice.text.includes("adjunto en PDF"));
  assert.ok(!notice.html.includes("solo lectura"));
});

test("the team notice draws the sent form: sections, lit chips, faded chips, escaped answers", () => {
  const answers = { nombre: "Ana", pais: "", hoy: ["Cansancio", "Miedo"], trato: ["En femenino"], vida: "<script>x</script>" };
  const { html } = customBriefNoticeEmail({ crisis: false, url: "u", adminUrl: "a", dueAt: new Date(), callName: "Ana", attached: true, answers });
  assert.ok(html.includes("Formulario enviado · solo lectura"));
  assert.ok(html.includes("Sobre ti") && html.includes("Tu intención") && html.includes("Tu paisaje interior"));
  assert.ok(html.includes("✓ Cansancio") && html.includes("✓ Miedo") && html.includes("✓ En femenino"));
  assert.ok(html.includes(">Ansiedad</span>") && !html.includes("✓ Ansiedad"));
  assert.ok(html.includes("Sin respuesta"));
  assert.ok(html.includes("&lt;script&gt;x&lt;/script&gt;") && !html.includes("<script>"));
});

test("the team notice goes to the admins plus BRIEF_NOTICE_EMAILS, once each", () => {
  assert.deepEqual(briefNoticeRecipients({ ADMIN_EMAILS: "Hellen@x.com, keyron@x.com", BRIEF_NOTICE_EMAILS: "ventas@x.com hellen@x.com" }), ["hellen@x.com", "keyron@x.com", "ventas@x.com"]);
  assert.deepEqual(briefNoticeRecipients({}), []);
});

test("the form PDF carries every answer, in Spanish characters", async () => {
  const f = fullAnswers();
  const parsed = validateAnswers(f.get, f.getAll);
  assert.ok(parsed.ok);
  const pdf = briefPdf({ callName: "Ana María", accountEmail: "ana@correo.com", accountName: null, sentAt: new Date("2026-12-10T10:00:00Z"), dueAt: new Date("2026-12-18T10:00:00Z"), source: "order", crisis: false, answers: parsed.answers });
  assert.equal(pdf.filename, "formulario-ana-maria-2026-12-10.pdf");
  const raw = pdf.content.toString("latin1");
  assert.ok(raw.startsWith("%PDF-1.4") && raw.trimEnd().endsWith("%%EOF"));
  assert.ok(raw.includes("(Para: Ana Mar\u00eda)"), "accents as WinAnsi bytes");
  assert.ok(raw.includes("Estoy empezando de nuevo."));
  // The xref offsets point at the objects.
  const xref = Number(raw.match(/startxref\n(\d+)/)![1]);
  assert.ok(raw.slice(xref).startsWith("xref"));
  for (const [, off, n] of [...raw.slice(xref).matchAll(/(\d{10}) 00000 n /g)].map((m, i) => [m, Number(m[1]), i + 1] as const)) {
    assert.ok(raw.slice(off).startsWith(`${n} 0 obj`), `object ${n}`);
  }
});

test("an MP4 with images is shown as video; one with only sound is stored as audio", async () => {
  const { isVideoKey, storedExtension } = await import("../../lib/custom-meditation/validate.ts");
  assert.equal(isVideoKey("personalizadas/x/abc.mp4"), true);
  assert.equal(isVideoKey("personalizadas/x/abc.m4a"), false);
  assert.equal(isVideoKey("personalizadas/x/abc.mp3"), false);
  assert.equal(isVideoKey(null), false);
  assert.equal(storedExtension("mp4", true), "mp4");
  assert.equal(storedExtension("mp4", false), "m4a");
  assert.equal(storedExtension("mp3", false), "mp3");
});

test("panel labels: courtesy is never «Cancelada»; a paid plan shows its real state", async () => {
  const { customAccessState, customOriginLabel } = await import("../../lib/admin/format.ts");
  const now = new Date("2026-12-22T12:00:00Z");
  const later = new Date("2027-12-13T12:00:00Z");
  const past = new Date("2026-12-01T12:00:00Z");
  const plan = (status: string, courtesy: boolean, periodEnd: Date | null) => ({ source: "premium" as const, status, courtesy, planKey: "premium_yearly", periodEnd });
  assert.equal(customOriginLabel(plan("canceled", true, later)), "Cortesía · Premium anual");
  assert.equal(customOriginLabel(plan("active", false, later)), "Comprada con su plan · Premium anual");
  assert.equal(customOriginLabel({ source: "order", status: "approved", courtesy: false, planKey: null, periodEnd: null }), "Compra en la tienda");
  assert.match(customAccessState(plan("canceled", true, later), now), /^Activa hasta el /);
  assert.match(customAccessState(plan("canceled", true, past), now), /^Terminada el /);
  assert.equal(customAccessState(plan("revoked", true, later), now), "Cortesía quitada");
  assert.equal(customAccessState(plan("active", false, later), now), "Activa");
  assert.equal(customAccessState(plan("past_due", false, later), now), "Pago atrasado");
  assert.match(customAccessState(plan("canceled", false, later), now), /^Cancelada · con acceso hasta el /);
  assert.match(customAccessState(plan("canceled", false, past), now), /^Cancelada · terminó el /);
  assert.equal(customAccessState(plan("revoked", false, later), now), "Revocada (reembolso o contracargo)");
  assert.equal(customAccessState({ source: "order", status: "approved", courtesy: false, planKey: null, periodEnd: null }, now), "Pago aprobado");
  assert.equal(customAccessState({ source: "order", status: "refunded", courtesy: false, planKey: null, periodEnd: null }, now), "Reembolsado");
});

test("archive: a delivered meditation moves to «Archivadas» once the same person asks for a newer one", async () => {
  const { archivedIds } = await import("../../lib/custom-meditation/service.ts");
  const d = (n: number) => new Date(2026, 11, n);
  const ids = archivedIds([
    { id: "a1", userId: "a", briefAt: d(1), deliveredAt: d(3) },
    { id: "a2", userId: "a", briefAt: d(10), deliveredAt: null },
    { id: "b1", userId: "b", briefAt: d(1), deliveredAt: d(2) },
    { id: "c1", userId: "c", briefAt: d(1), deliveredAt: null },
    { id: "c2", userId: "c", briefAt: d(5), deliveredAt: null },
  ]);
  assert.deepEqual([...ids], ["a1"]);
});
