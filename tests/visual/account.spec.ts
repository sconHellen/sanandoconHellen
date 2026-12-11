/** "Mi cuenta" (decision of 2026-12-11): the person button beside «Salir» and its two views. */
import { expect, test } from "@playwright/test";
import { eq } from "drizzle-orm";
import * as schema from "../../db/schema.ts";
import { createMember, lastEmailTo, linkIn, signInContext, TEST_DB, testDb } from "./db.ts";

test.skip(!TEST_DB, "needs TEST_DATABASE_URL");

const codeIn = (text: string) => text.match(/\b(\d{6})\b/)![1]!;

test("with a plan: data, membership (cancel, pause, change), forms and security", async ({ browser, baseURL }) => {
  const m = await createMember({ keys: ["catalog", "breathing", "sounds", "custom_meditation", "community"] });
  await testDb()
    .insert(schema.subscriptions)
    .values({ userId: m.id, planKey: "premium_monthly", tier: "premium", period: "monthly", status: "active", hotmartSubscriberCode: `ACC-${m.id}`, currentPeriodEnd: new Date(Date.now() + 20 * 86400_000) });
  const context = await browser.newContext();
  await signInContext(context, baseURL!, m.id);
  const page = await context.newPage();
  await page.goto("/miembros");

  const menuButton = page.getByRole("button", { name: "Mi cuenta" });
  await expect(menuButton).toHaveAttribute("aria-expanded", "false");
  await menuButton.click();
  const menu = page.getByRole("navigation", { name: "Mi cuenta" });
  await expect(menu.getByRole("link")).toHaveText(["Mis datos", "Mi membresía", "Mis formularios", "Seguridad de mi cuenta"]);
  await expect(page.getByText(m.email).first()).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(menu).toBeHidden();
  await menuButton.click();
  await menu.getByRole("link", { name: "Mi membresía" }).click();
  await expect(page).toHaveURL(/\/miembros\/cuenta#membresia$/);

  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Ana, esta es tu cuenta");
  await expect(page.locator("[data-account-email]")).toHaveText(m.email);
  const membership = page.locator("#membresia");
  await expect(membership.getByRole("heading", { name: "Plan Premium" })).toBeVisible();
  await expect(membership.getByText(/Se renueva automáticamente el/)).toBeVisible();
  await expect(membership.getByRole("button", { name: "Cancelar mi plan" })).toBeVisible();
  await membership.getByText("Pausar mi plan").click();
  await expect(membership.getByText(/Hotmart no permite pausar una suscripción/)).toBeVisible();
  await membership.getByText("Cambiar de plan").click();
  await expect(membership.getByRole("link", { name: "consumer.hotmart.com" })).toHaveAttribute("href", "https://consumer.hotmart.com");

  // Premium: the meditation of this month is a form to fill in, with its own link.
  const forms = page.locator("[data-forms]");
  await expect(forms.getByRole("link", { name: /Formulario por completar/ })).toHaveAttribute("href", "/miembros/personalizada/premium");

  const security = page.locator("#seguridad");
  await expect(security.getByText("Chrome en Linux", { exact: true })).toBeVisible();
  await expect(security.getByText("Este dispositivo")).toBeVisible();
  await expect(security.locator("[data-activity]")).toContainText("Entraste a tu cuenta");
  await context.close();
});

test("only a personalised meditation: no membership; each form has its own page, private", async ({ browser, baseURL }) => {
  const m = await createMember({ keys: [] });
  const db = testDb();
  const [order] = await db.insert(schema.orders).values({ userId: m.id, serviceKey: "custom_pack", status: "approved", hotmartTransaction: `HP-ACC-${m.id.slice(0, 8)}` }).returning({ id: schema.orders.id });
  const now = new Date();
  const [brief] = await db
    .insert(schema.customMeditations)
    .values({ orderId: order!.id, orderSlot: 0, userId: m.id, callName: "Sol", intention: "Quiero dormir mejor cada noche.", briefAt: now, dueAt: new Date(now.getTime() + 8 * 86400_000) })
    .returning({ id: schema.customMeditations.id });
  const context = await browser.newContext();
  await signInContext(context, baseURL!, m.id);
  const page = await context.newPage();
  await page.goto("/miembros");
  await page.getByRole("button", { name: "Mi cuenta" }).click();
  await expect(page.getByRole("navigation", { name: "Mi cuenta" }).getByRole("link")).toHaveText(["Mis datos", "Mis formularios", "Seguridad de mi cuenta"]);

  await page.goto("/miembros/cuenta");
  await expect(page.locator("#membresia")).toHaveCount(0);
  const forms = page.locator("[data-forms]");
  await expect(forms.getByRole("link")).toHaveCount(2);
  await expect(forms.getByRole("link", { name: /Formulario por completar/ })).toHaveAttribute("href", `/miembros/personalizada/${order!.id}`);
  const sent = forms.getByRole("link", { name: /Meditación para Sol/ });
  await expect(sent).toContainText("Hellen la está creando");
  await sent.click();
  await expect(page).toHaveURL(new RegExp(`/miembros/formulario/${brief!.id}$`));
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Meditación para Sol");
  await expect(page.getByText("Quiero dormir mejor cada noche.")).toBeVisible();

  // Mi espacio links to the same page.
  await page.goto("/miembros#personalizada");
  await page.locator("#personalizada").getByText("Lo que le contaste").click();
  await expect(page.getByRole("link", { name: "Abrir el formulario en su propia página" })).toHaveAttribute("href", `/miembros/formulario/${brief!.id}`);

  // Nobody else can open it.
  const stranger = await browser.newContext();
  const other = await createMember();
  await signInContext(stranger, baseURL!, other.id);
  const res = await (await stranger.newPage()).goto(`/miembros/formulario/${brief!.id}`);
  expect(res?.status()).toBe(404);
  await Promise.all([context.close(), stranger.close()]);
});

test("email change: a code to the new address; the old one can undo it with «No fui yo»", async ({ browser, baseURL }) => {
  const m = await createMember();
  const fresh = `nuevo-${m.id.slice(0, 8)}@prueba.test`;
  const context = await browser.newContext();
  await signInContext(context, baseURL!, m.id);
  const page = await context.newPage();
  await page.goto("/miembros/cuenta#datos");
  await page.getByRole("button", { name: "Cambiar mi correo" }).click();
  await page.getByLabel("Nuevo correo").fill(m.email);
  await page.getByRole("button", { name: "Enviarme el código" }).click();
  await expect(page.locator("#datos").getByRole("alert")).toHaveText("Ese ya es el correo de tu cuenta.");
  await page.getByLabel("Nuevo correo").fill(fresh);
  await page.getByRole("button", { name: "Enviarme el código" }).click();
  await expect(page.getByText(`Te enviamos un código a ${fresh}`)).toBeVisible();
  const code = codeIn((await lastEmailTo(fresh, /Tu código para cambiar tu correo/)).text);
  await page.getByLabel("Código").fill(code === "000000" ? "111111" : "000000");
  await page.getByRole("button", { name: "Confirmar mi nuevo correo" }).click();
  await expect(page.locator("#datos").getByRole("alert")).toContainText("Ese código no es correcto");
  await page.getByLabel("Código").fill(code);
  await page.getByRole("button", { name: "Confirmar mi nuevo correo" }).click();
  await expect(page.getByRole("status")).toContainText(`desde ahora tu cuenta usa ${fresh}`);
  await page.reload();
  await expect(page.locator("[data-account-email]")).toHaveText(fresh);
  await expect(page.locator("[data-activity]")).toContainText("Cambiaste tu correo");

  // The old address gets the notice; «No fui yo» puts it back and closes the session.
  const notice = await lastEmailTo(m.email, /El correo de tu cuenta cambió/);
  expect(notice.text).toContain(fresh);
  const other = await browser.newContext();
  const revert = await other.newPage();
  await revert.goto(linkIn(notice.text, "/acceso/recuperar-correo?token="));
  await revert.getByRole("button", { name: "Recuperar mi cuenta" }).click();
  await expect(revert.getByRole("status")).toContainText("tu cuenta volvió a este correo");
  const [u] = await testDb().select({ email: schema.users.email }).from(schema.users).where(eq(schema.users.id, m.id));
  expect(u!.email).toBe(m.email);
  await page.goto("/miembros/cuenta");
  await expect(page).toHaveURL(/\/acceso\/entrar/);
  await Promise.all([context.close(), other.close()]);
});
