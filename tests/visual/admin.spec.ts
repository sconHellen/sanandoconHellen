/**
 * Admin panel in a real browser. Sign-in is email + a 6-digit code read from the test outbox.
 */
import { expect, test, type Page } from "@playwright/test";
import { eq } from "drizzle-orm";
import * as schema from "../../db/schema.ts";
import { adminContext, createMember, lastEmailTo, linkIn, signInContext, TEST_DB, testDb } from "./db.ts";
import { asNewVisitor } from "./helpers.ts";

test.skip(!TEST_DB, "needs TEST_DATABASE_URL");

async function askCode(page: Page, email: string) {
  await page.goto("/admin/entrar");
  await page.getByLabel("Correo").fill(email);
  await page.getByRole("button", { name: "Enviarme el código" }).click();
  await expect(page.getByText("le llegó un código de 6 dígitos")).toBeVisible();
}

function codeIn(text: string) {
  const m = /: (\d{6})\b/.exec(text);
  if (!m) throw new Error("no code in email");
  return m[1]!;
}

test("visitors are sent to the admin sign-in; admin pages are noindex", async ({ page }) => {
  await page.goto("/admin/personas");
  await expect(page).toHaveURL(/\/admin\/entrar$/);
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
  expect((await page.request.get("/admin/exportar/regalo")).status()).toBe(401);
  // Only the email form: no passkeys, no other ways in.
  await expect(page.locator("form button")).toHaveCount(1);
  await expect(page.getByRole("textbox")).toHaveCount(1);
  await expect(page.getByText(/passkey/i)).toHaveCount(0);
});

test("code: an admin types the emailed code and enters; the code works once; a wrong one is refused", async ({ browser }) => {
  const context = await browser.newContext();
  await asNewVisitor(context);
  const page = await context.newPage();

  await askCode(page, "admin-e2e@prueba.test");
  const code = codeIn((await lastEmailTo("admin-e2e@prueba.test", /Tu código para el panel/)).text);
  const wrong = code === "000000" ? "111111" : "000000";
  await page.getByLabel("Código").fill(wrong);
  await page.getByRole("button", { name: "Entrar al panel" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "no es correcto" })).toBeVisible();

  await page.getByLabel("Código").fill(code);
  await page.getByRole("button", { name: "Entrar al panel" }).click();
  await expect(page).toHaveURL(/\/admin$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Resumen");

  // The session cookie lasts a week.
  const cookie = (await context.cookies()).find((c) => c.name === "__Host-sch_admin");
  expect(cookie!.expires * 1000 - Date.now()).toBeGreaterThan(6.9 * 86400_000);

  // Signed out, the same code does not work again.
  await page.getByRole("button", { name: "Salir" }).click();
  await expect(page).toHaveURL(/\/admin\/entrar$/);
  await askCode(page, "admin-e2e@prueba.test");
  await page.getByLabel("Código").fill(code);
  await page.getByRole("button", { name: "Entrar al panel" }).click();
  await expect(page.getByRole("alert").filter({ hasText: /no es correcto|ya no sirve/ })).toBeVisible();
  await expect(page).toHaveURL(/\/admin\/entrar$/);
  await context.close();
});

test("strangers get the same answer and no email", async ({ page, context }) => {
  await asNewVisitor(context);
  await askCode(page, "intrusa@prueba.test");
  await expect(lastEmailTo("intrusa@prueba.test", undefined, 1500)).rejects.toThrow();
  const users = await testDb().select().from(schema.users).where(eq(schema.users.email, "intrusa@prueba.test"));
  expect(users).toHaveLength(0);
});

test("Seguridad: one admin closes the other admin's open session", async ({ browser, baseURL }) => {
  const other = await browser.newContext();
  const otherId = await adminContext(other, baseURL!, "admin-dos@prueba.test");
  const mine = await browser.newContext();
  await adminContext(mine, baseURL!);
  const page = await mine.newPage();
  await page.goto("/admin/seguridad");
  await expect(page.getByRole("heading", { name: "Sesiones abiertas del panel" })).toBeVisible();
  const rows = page.getByRole("row", { name: /admin-dos@prueba\.test/ });
  for (let n = await rows.count(); n > 0; n--) {
    await rows.first().getByRole("button", { name: "Cerrar sesión" }).click();
    await expect(rows).toHaveCount(n - 1);
  }

  const otherPage = await other.newPage();
  await otherPage.goto("/admin");
  await expect(otherPage).toHaveURL(/\/admin\/entrar$/);
  const open = await testDb().select().from(schema.adminSessions).where(eq(schema.adminSessions.userId, otherId));
  expect(open.every((s) => s.revokedAt !== null)).toBe(true);
  await other.close();
  await mine.close();
});

test("summary → approve a device under review → the person gets a link", async ({ browser, baseURL }) => {
  const ctx = await browser.newContext();
  await adminContext(ctx, baseURL!);
  const db = testDb();
  const m = await createMember();
  await db.insert(schema.subscriptions).values({ userId: m.id, planKey: "premium_monthly", tier: "premium", period: "monthly", status: "active", hotmartSubscriberCode: `S-${m.id}` });
  await db.insert(schema.devices).values({ userId: m.id, label: "Chrome en Windows", status: "active" });
  const [pend] = await db.insert(schema.devices).values({ userId: m.id, label: "Safari en iPad", status: "pending_review" }).returning();

  const page = await ctx.newPage();
  await page.goto("/admin");
  await expect(page.getByText("personas con plan activo")).toBeVisible();
  const row = page.getByRole("row", { name: new RegExp(m.email) });
  await expect(row).toContainText("Safari en iPad");
  await row.getByRole("button", { name: "Aprobar" }).click();
  await expect(page.getByRole("row", { name: new RegExp(m.email) })).toHaveCount(0);

  const [dev] = await db.select().from(schema.devices).where(eq(schema.devices.id, pend!.id));
  expect(dev!.status).toBe("active");
  await lastEmailTo(m.email, /enlace para entrar/);
  await ctx.close();
});

test("person page: search, resend link, export and erase with confirmation", async ({ browser, baseURL }) => {
  const ctx = await browser.newContext();
  await adminContext(ctx, baseURL!);
  const m = await createMember();
  const page = await ctx.newPage();

  await page.goto("/admin/personas");
  await page.getByLabel("Buscar por correo o nombre").fill(m.email);
  await page.getByRole("button", { name: "Buscar" }).click();
  await page.getByRole("link", { name: m.email }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Ana");

  await page.getByRole("button", { name: "Reenviar enlace de acceso" }).click();
  await expect(page.getByRole("status")).toContainText("Enlace de acceso enviado");
  await lastEmailTo(m.email, /enlace para entrar/);

  const download = await Promise.all([page.waitForEvent("download"), page.getByRole("link", { name: "Exportar sus datos (RGPD)" }).click()]).then(([d]) => d);
  const exported = JSON.parse(await (await download.createReadStream()).toArray().then((c) => Buffer.concat(c).toString()));
  expect(exported.user.email).toBe(m.email);

  await page.getByLabel("Escribe su correo para confirmar").fill("otro@correo.com");
  await page.getByRole("button", { name: "Borrar definitivamente" }).click();
  await expect(page.getByText("Para borrar, escribe el correo exacto")).toBeVisible();
  await page.getByLabel("Escribe su correo para confirmar").fill(m.email);
  await page.getByRole("button", { name: "Borrar definitivamente" }).click();
  await expect(page).toHaveURL(/\/admin\/personas\?borrado=1$/);
  const [u] = await testDb().select().from(schema.users).where(eq(schema.users.id, m.id));
  expect(u!.deletedAt).not.toBeNull();
  await ctx.close();
});

test("person actions: deactivate, activate, cancel a plan; all kept in the history", async ({ browser, baseURL }) => {
  const db = testDb();
  const ctx = await browser.newContext();
  await adminContext(ctx, baseURL!);
  const m = await createMember({ keys: [] });
  const code = `E2E-${m.id.slice(0, 8)}`;
  const [sub] = await db
    .insert(schema.subscriptions)
    .values({ userId: m.id, planKey: "basic_monthly", tier: "basic", period: "monthly", status: "active", hotmartSubscriberCode: code, currentPeriodEnd: new Date(Date.now() + 20 * 86400_000) })
    .returning({ id: schema.subscriptions.id });
  await db.insert(schema.entitlements).values(["catalog", "breathing", "sounds"].map((key) => ({ userId: m.id, key, subscriptionId: sub!.id })));

  // The member is signed in on their own device.
  const memberCtx = await browser.newContext();
  await asNewVisitor(memberCtx);
  await signInContext(memberCtx, baseURL!, m.id);
  const member = await memberCtx.newPage();
  await member.goto("/miembros");
  await expect(member).toHaveURL(/\/miembros/);

  const page = await ctx.newPage();
  await page.goto(`/admin/personas/${m.id}`);
  const actions = page.getByRole("region", { name: "Acciones" });

  await actions.getByLabel("Motivo (opcional)").first().fill("Pidió pausar su cuenta");
  await actions.getByRole("button", { name: "Desactivar" }).click();
  await expect(page.getByRole("status")).toContainText("Cuenta desactivada");
  const [off] = await db.select().from(schema.users).where(eq(schema.users.id, m.id));
  expect(off!.suspendedAt).not.toBeNull();
  await member.goto("/miembros");
  await expect(member).toHaveURL(/\/acceso\/entrar$/);

  await page.getByRole("region", { name: "Acciones" }).getByRole("button", { name: "Activar" }).click();
  await expect(page.getByRole("status")).toContainText("Cuenta activada");
  const [on] = await db.select().from(schema.users).where(eq(schema.users.id, m.id));
  expect(on!.suspendedAt).toBeNull();

  await page.getByRole("region", { name: "Acciones" }).getByLabel("Sí, cancelar este plan").check();
  await page.getByRole("region", { name: "Acciones" }).getByRole("button", { name: "Cancelar plan" }).click();
  await expect(page.getByRole("status")).toContainText("Plan cancelado");
  const [ended] = await db.select().from(schema.subscriptions).where(eq(schema.subscriptions.id, sub!.id));
  expect(ended!.status).toBe("revoked");
  expect(await db.select().from(schema.entitlements).where(eq(schema.entitlements.userId, m.id))).toHaveLength(0);

  const history = page.getByRole("heading", { name: "Histórico" }).locator("..");
  await expect(history).toContainText("cuenta desactivada");
  await expect(history).toContainText("Pidió pausar su cuenta");
  await expect(history).toContainText("cuenta activada");
  await expect(history).toContainText("plan cancelado");

  await page.getByRole("link", { name: "Histórico" }).click();
  await expect(page).toHaveURL(/\/admin\/historico$/);
  await expect(page.getByRole("link", { name: "Ana" }).first()).toBeVisible();
  await memberCtx.close();
  await ctx.close();
});

test("gift list downloads as CSV; other sections render", async ({ browser, baseURL }) => {
  const ctx = await browser.newContext();
  await adminContext(ctx, baseURL!);
  await testDb().insert(schema.emailSignups).values({ list: "gift", email: `regalo-${Date.now()}@prueba.test`, name: "=cmd", consentAt: new Date(), privacyVersion: "0-draft" });
  const res = await ctx.request.get("/admin/exportar/regalo");
  expect(res.status()).toBe(200);
  expect(res.headers()["content-type"]).toContain("text/csv");
  expect(await res.text()).toContain("'=cmd");

  const page = await ctx.newPage();
  for (const [path, h1] of [["/admin/suscripciones", "Suscripciones"], ["/admin/pedidos", "Pedidos de servicios"], ["/admin/hotmart", "Avisos de Hotmart"], ["/admin/regalo", "Correos del regalo"], ["/admin/actividad", "Actividad"], ["/admin/seguridad", "Seguridad"]] as const) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(h1);
  }
  await ctx.close();
});

for (const width of [390, 1280]) {
  test(`admin layout has no horizontal scroll at ${width}px`, async ({ browser, baseURL }) => {
    const ctx = await browser.newContext({ viewport: { width, height: 900 } });
    await adminContext(ctx, baseURL!);
    const page = await ctx.newPage();
    for (const path of ["/admin", "/admin/personas", "/admin/suscripciones", "/admin/hotmart", "/admin/regalo", "/admin/actividad", "/admin/seguridad"]) {
      await page.goto(path);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow, path).toBeLessThanOrEqual(0);
    }
    await ctx.close();
  });
}

test("courtesy access from the panel: the person gets the link, enters and hears paid audio", async ({ browser, baseURL }) => {
  const adminCtx = await browser.newContext();
  await adminContext(adminCtx, baseURL!);
  const page = await adminCtx.newPage();
  const email = `cortesia-${Date.now()}@prueba.test`;
  await page.goto("/admin/personas");
  await page.getByText("Dar acceso de cortesía (sin pasar por Hotmart)").click();
  await page.getByLabel("Correo", { exact: true }).fill(email);
  await page.getByLabel("Plan").selectOption("basic_monthly");
  await page.getByLabel("Duración").selectOption("7");
  await page.getByRole("button", { name: "Dar acceso de cortesía" }).click();
  await expect(page.getByText(`Bienestar mensual por 7 días para ${email}`)).toBeVisible();

  await page.getByLabel("Buscar por correo o nombre").fill(email);
  await page.getByRole("button", { name: "Buscar" }).click();
  await expect(page.getByRole("row", { name: new RegExp(email) })).toContainText("Cortesía Bienestar mensual");

  // The person enters with the emailed link and the paid audio opens.
  const member = await browser.newContext();
  await asNewVisitor(member);
  const m = await member.newPage();
  await m.goto(linkIn((await lastEmailTo(email, /acceso/i)).text, "/acceso/confirmar?token="));
  await expect(m).toHaveURL(/\/acceso\/terminos$/);
  await expect(m.getByRole("checkbox")).toHaveCount(3);
  for (const b of await m.getByRole("checkbox").all()) await b.check();
  await m.getByRole("button", { name: "Aceptar y continuar" }).click();
  await expect(m).toHaveURL(/\/miembros$/);
  expect((await member.request.get("/api/media/respiraciones/fondo/seda", { maxRedirects: 0 })).status()).toBe(200);
  await Promise.all([adminCtx.close(), member.close()]);
});
