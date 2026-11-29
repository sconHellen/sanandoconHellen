import { test } from "node:test";
import assert from "node:assert/strict";
import { accessLinkEmail, newDeviceEmail } from "../../lib/email/templates.ts";

test("access link email: link, single use and expiry are explained; names are escaped", () => {
  const m = accessLinkEmail({ name: "Ana <script>", url: "https://www.sanandoconhellen.com/acceso/confirmar?token=abc&x=1", welcome: true });
  assert.equal(m.subject, "Tu acceso a Sanando con Hellen");
  assert.ok(m.html.includes("Ana &lt;script&gt;") && !m.html.includes("<script>"));
  assert.ok(m.html.includes("token=abc&amp;x=1"));
  assert.ok(m.text.includes("https://www.sanandoconhellen.com/acceso/confirmar?token=abc&x=1"));
  assert.match(m.text, /una sola vez y vence en 15 minutos/);
  assert.match(m.html, /no sustituyen la atención médica/);
});

test("new device email names the device and offers 'No fui yo'", () => {
  const m = newDeviceEmail({ name: null, deviceLabel: "Safari en iPhone", when: new Date("2026-12-01T10:00:00Z"), revokeUrl: "https://x/acceso/no-fui-yo?token=t" });
  assert.equal(m.subject, "Tu cuenta se abrió en un nuevo dispositivo");
  assert.ok(m.html.includes("Safari en iPhone") && m.html.includes("No fui yo"));
  assert.ok(m.text.includes("https://x/acceso/no-fui-yo?token=t"));
});
