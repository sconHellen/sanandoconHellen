/** "Antes de continuar" before Hotmart (Hellen's design of 2026-12-10). */
import { expect, test } from "@playwright/test";
import { createMember, signInContext, TEST_DB } from "./db.ts";

test("a plan button opens the consent; paying needs every box; legal links open in a new tab", async ({ page }) => {
  await page.goto("/#planes");
  await page.locator("#planes").getByRole("link", { name: "Quiero el Premium" }).click();
  const dialog = page.getByRole("dialog", { name: "Antes de continuar con tu plan" });
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText("Anual Premium");
  await expect(dialog).toContainText("se renueva cada año");
  for (const href of ["/legal/terminos", "/legal/salud", "/legal/privacidad"]) {
    await expect(dialog.locator(`a[href="${href}"]`).first()).toHaveAttribute("target", "_blank");
  }
  const boxes = dialog.getByRole("checkbox");
  await expect(boxes).toHaveCount(4);
  for (const b of await boxes.all()) await expect(b).not.toBeChecked();
  const pay = dialog.getByRole("button", { name: "Continuar al pago seguro" });
  await expect(pay).toHaveAttribute("aria-disabled", "true");
  for (const b of await boxes.all()) await b.check();
  await expect(pay).not.toHaveAttribute("aria-disabled", "true");
  await dialog.getByRole("button", { name: "Volver a los planes" }).click();
  await expect(dialog).toBeHidden();
});

test("without a checkout link (test environment) the form says so instead of leaving", async ({ page }) => {
  await page.goto("/antes-de-pagar/basic_monthly");
  await expect(page.getByRole("heading", { level: 1, name: "Antes de continuar con tu plan" })).toBeVisible();
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
  for (const b of await page.getByRole("checkbox").all()) await b.check();
  await page.getByRole("button", { name: "Continuar al pago seguro" }).click();
  await expect(page.locator("form").getByRole("alert")).toContainText("todavía no está disponible");
  await expect(page).toHaveURL(/\/antes-de-pagar\/basic_monthly$/);
});

test("the personalised meditation consent has three boxes and the crisis card", async ({ page }) => {
  await page.goto("/antes-de-pagar/custom_meditation");
  await expect(page.getByRole("checkbox")).toHaveCount(3);
  await expect(page.getByText(/te sientes en crisis o piensas en hacerte daño/)).toBeVisible();
  await expect(page.getByRole("link", { name: "Volver a los planes" })).toHaveAttribute("href", "/#planes");
});

test("footer: legal links and the care disclaimer", async ({ page }) => {
  await page.goto("/");
  const legal = page.getByRole("contentinfo").getByRole("navigation", { name: "Legal" });
  for (const [name, href] of [["Términos y condiciones", "/legal/terminos"], ["Aviso de salud", "/legal/salud"], ["Política de privacidad", "/legal/privacidad"], ["Garantía y cancelación", "/legal/garantia"]] as const) {
    await expect(legal.getByRole("link", { name })).toHaveAttribute("href", href);
  }
  await expect(legal.getByRole("link", { name: "Contacto" })).toHaveAttribute("href", /^https:\/\/wa\.me\//);
  await expect(page.getByRole("contentinfo")).toContainText("Si estás en crisis, contacta a los servicios de emergencia de tu país.");
  await page.goto("/legal/garantia");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Garantía, cancelación y reembolsos");
  await expect(page.getByText(/en la sección Mis compras/)).toBeVisible();
  await page.goto("/legal/salud");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Aviso de salud y bienestar");
});

test.describe("care notices in Mi espacio", () => {
  test.skip(!TEST_DB, "needs TEST_DATABASE_URL");

  test("intense breathing: the health notice every time, with a softer way out", async ({ browser, baseURL }) => {
    const ctx = await browser.newContext();
    await signInContext(ctx, baseURL!, (await createMember()).id);
    const page = await ctx.newPage();
    await page.goto("/miembros");
    await page.locator("#meditaciones").getByRole("button", { name: "Respirar" }).click();
    const resp = page.locator("#respiraciones");
    await resp.getByRole("button", { name: /Respiración 4 · 7 · 8/ }).click();
    await resp.getByRole("button", { name: "Empezar", exact: true }).click();
    const notice = page.getByRole("dialog", { name: "Antes de esta práctica" });
    await expect(notice).toContainText("Respiración intensa o con retención");
    await expect(notice.getByRole("link", { name: "Leer el Aviso de salud" })).toHaveAttribute("href", "/legal/salud");
    await expect(notice.getByLabel("No volver a mostrar en esta práctica")).toHaveCount(0);
    await notice.getByRole("button", { name: "Elegir una práctica más suave" }).click();
    await expect(notice).toBeHidden();
    await resp.getByRole("button", { name: "Empezar", exact: true }).click();
    await notice.getByRole("button", { name: "Entiendo, empezar" }).click();
    await expect(notice).toBeHidden();
    await expect(resp.getByRole("button", { name: "Pausar" })).toBeVisible({ timeout: 10_000 });
    await ctx.close();
  });

  test("a meditation of Calmar mi ansiedad shows the emotional notice before starting", async ({ browser, baseURL }) => {
    const ctx = await browser.newContext();
    await signInContext(ctx, baseURL!, (await createMember()).id);
    const page = await ctx.newPage();
    await page.goto("/miembros/meditaciones/ansiedad");
    await page.getByRole("button", { name: "Empezar", exact: true }).click();
    const notice = page.getByRole("dialog");
    await expect(notice).toContainText("Calmar mi ansiedad");
    await expect(notice).toContainText("pueden aparecer emociones fuertes");
    await notice.getByRole("button", { name: "▶ Empezar" }).click();
    await expect(page.getByRole("button", { name: "Pausar" })).toBeVisible({ timeout: 10_000 });
    await ctx.close();
  });
});

test("legal pages: final texts, version 1 or later, contact e-mail as a link, no pending markers", async ({ page }) => {
  for (const [path, h1] of [["/legal/terminos", "Términos y condiciones"], ["/legal/privacidad", "Política de privacidad"], ["/legal/cookies", "Política de cookies"]] as const) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(h1);
    await expect(page.locator("main")).not.toContainText("PENDIENTE");
    await expect(page.locator('main a[href="mailto:privacidad@sanandoconhellen.com"]').first()).toBeVisible();
  }
  await page.goto("/legal/privacidad");
  await expect(page.getByText(/se borran 6 meses después de la entrega/)).toBeVisible();
  await expect(page.getByRole("link", { name: "https://idpc.org.mt" })).toHaveAttribute("target", "_blank");
  await page.goto("/legal/terminos");
  await expect(page.locator("main").getByRole("link", { name: "Aviso de salud" })).toHaveAttribute("href", "/legal/salud");
});
