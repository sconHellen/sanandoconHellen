import { test } from "node:test";
import assert from "node:assert/strict";
import { accessLinkEmail, loginCodeEmail, newDeviceEmail } from "../../lib/email/templates.ts";

test("access link email: link, single use and expiry are explained; names are escaped", () => {
  const m = accessLinkEmail({ name: "Ana <script>", url: "https://www.sanandoconhellen.com/acceso/confirmar?token=abc&x=1", welcome: true });
  assert.equal(m.subject, "Tu acceso a Sanando con Hellen");
  assert.ok(m.html.includes("Ana &lt;script&gt;") && !m.html.includes("<script>"));
  assert.ok(m.html.includes("token=abc&amp;x=1"));
  assert.ok(m.text.includes("https://www.sanandoconhellen.com/acceso/confirmar?token=abc&x=1"));
  assert.match(m.text, /una sola vez y vence en 12 horas\. Si ya venció, ingresa de nuevo tu correo para pedir un acceso nuevo: https?:\/\/\S+\/acceso\/entrar/);
  assert.match(m.html, /no sustituyen la atención médica/);
});

test("new device email names the device and offers 'No fui yo'", () => {
  const m = newDeviceEmail({ name: null, deviceLabel: "Safari en iPhone", when: new Date("2026-12-01T10:00:00Z"), revokeUrl: "https://x/acceso/no-fui-yo?token=t" });
  assert.equal(m.subject, "Tu cuenta se abrió en un nuevo dispositivo");
  assert.ok(m.html.includes("Safari en iPhone") && m.html.includes("No fui yo"));
  assert.ok(m.text.includes("https://x/acceso/no-fui-yo?token=t"));
});

test("sign-in code email: the code in the subject and body, valid 2 days", () => {
  const m = loginCodeEmail({ name: "<Ana>", code: "048213", hours: 48 });
  assert.equal(m.subject, "Tu código para entrar: 048213");
  assert.ok(m.html.includes("048213") && m.html.includes("&lt;Ana&gt;") && m.html.includes("2 días"));
  assert.ok(m.text.includes("048213") && m.text.includes("2 días"));
});

test("personalised-meditation emails: the link lasts 12 hours, with a button to ask for a new access", async () => {
  const { customOrderEmail, customFormReminderEmail } = await import("../../lib/email/templates.ts");
  for (const m of [
    customOrderEmail({ name: "Ana", url: "https://x/acceso/confirmar?token=t", loginUrl: "https://x/acceso/entrar", dueDays: 8 }),
    customFormReminderEmail({ name: "Ana", url: "https://x/acceso/confirmar?token=t", loginUrl: "https://x/acceso/entrar", dueDays: 8, pack: false }),
  ]) {
    assert.match(m.html, /vence en <strong>12 horas<\/strong>/);
    assert.match(m.html, /href="https:\/\/x\/acceso\/entrar"[^>]*>Ingresar mi correo</);
    assert.ok(!m.html.includes("minutos</strong>"));
    assert.match(m.text, /vence en 12 horas\. Si ya venció, ingresa de nuevo tu correo para pedir un acceso nuevo: https:\/\/x\/acceso\/entrar/);
  }
});

test("courtesy status in the panel: Pendiente until the first sign-in, then Activa", async () => {
  const { courtesyStatusLabel } = await import("../../lib/admin/format.ts");
  const now = new Date("2026-12-11T10:00:00Z");
  const later = new Date("2027-01-11T10:00:00Z");
  assert.equal(courtesyStatusLabel("canceled", later, false, now), "Pendiente");
  assert.equal(courtesyStatusLabel("canceled", later, true, now), "Activa");
  assert.equal(courtesyStatusLabel("canceled", new Date("2026-12-01T00:00:00Z"), true, now), "Terminada");
  assert.equal(courtesyStatusLabel("revoked", later, true, now), "Quitada");
});

test("change request notice: the person's text escaped, the reply date, a link to the panel", async () => {
  const { customChangeNoticeEmail } = await import("../../lib/email/templates.ts");
  const m = customChangeNoticeEmail({ callName: "Luz", accountEmail: "luz@correo.com", message: "Mi nombre es <Luz María>", afterDelivery: false, crisis: false, replyBy: new Date("2026-12-16T10:00:00Z"), url: "https://x/admin/personalizadas/1" });
  assert.equal(m.subject, "Pedido de cambio de la meditación de Luz");
  assert.match(m.html, /Mi nombre es &lt;Luz María&gt;/);
  assert.match(m.html, /16 de diciembre de 2026/);
  assert.match(m.text, /todavía sin entregar/);
  assert.match(m.html, /href="https:\/\/x\/admin\/personalizadas\/1"/);
  const urgent = customChangeNoticeEmail({ callName: "Luz", accountEmail: "luz@correo.com", message: "x", afterDelivery: true, crisis: true, replyBy: new Date(), url: "https://x" });
  assert.match(urgent.subject, /^PRIORIDAD/);
});
