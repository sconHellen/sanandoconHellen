/** Members' tabs (Phase 5, delivery 1): catalogue, filters, progress, sounds, breathing, sessions. */
import { expect, test } from "@playwright/test";
import { createMember, signInContext, TEST_DB } from "./db.ts";

test.skip(!TEST_DB, "needs TEST_DATABASE_URL");

test("catalogue: 19 meditations, filters by group, progress saved on the server shows up everywhere", async ({ browser, baseURL }) => {
  const ctx = await browser.newContext();
  await signInContext(ctx, baseURL!, (await createMember()).id);
  const page = await ctx.newPage();

  await page.goto("/miembros/meditaciones");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Encuentra la meditación que necesitas hoy");
  await expect(page.locator("main article")).toHaveCount(19);
  await page.getByRole("link", { name: "Sanar", exact: true }).click();
  await expect(page).toHaveURL(/grupo=sanar$/);
  await expect(page.locator("main article")).toHaveCount(5);

  await page.getByRole("link", { name: "Escuchar" }).first().click();
  await expect(page).toHaveURL(/\/miembros\/meditaciones\/piedra$/);
  await expect(page.getByRole("heading", { name: "El recorrido" })).toBeVisible();

  // The player reports progress (delivery 2); here we call the same endpoint it uses.
  const save = (position: number) =>
    page.evaluate(async (p) => (await fetch("/api/progress", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ meditation: "piedra", position: p }) })).status, position);
  expect(await save(300)).toBe(200);
  await page.goto("/miembros");
  await expect(page.getByRole("heading", { name: "Retomar donde lo dejaste" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Continuar" })).toHaveAttribute("href", "/miembros/meditaciones/piedra");
  await page.goto("/miembros/meditaciones?grupo=sanar");
  await expect(page.getByRole("img", { name: /Escuchada al 41 %/ })).toBeVisible();

  expect(await save(720)).toBe(200);
  await page.goto("/miembros/meditaciones?grupo=sanar");
  await expect(page.getByText("Escuchada", { exact: true })).toBeVisible();

  // Cross-site and invalid requests are refused.
  const bad = await ctx.request.post("/api/progress", { headers: { Origin: "https://otro.example" }, data: { meditation: "piedra", position: 1 } });
  expect(bad.status()).toBe(403);
  await ctx.close();
});

test("without a plan the catalogue points to the plans and the player page is closed", async ({ browser, baseURL }) => {
  const ctx = await browser.newContext();
  await signInContext(ctx, baseURL!, (await createMember({ keys: [] })).id);
  const page = await ctx.newPage();
  await page.goto("/miembros/meditaciones");
  await expect(page.getByRole("link", { name: "Con tu plan" })).toHaveCount(19);
  await page.goto("/miembros/meditaciones/piedra");
  await expect(page).toHaveURL(/\/miembros\/meditaciones$/);
  await page.goto("/miembros/sonidos");
  await expect(page.getByText("Los sonidos se abren con tu plan")).toBeVisible();
  await ctx.close();
});

test("sounds, breathing and sessions tabs", async ({ browser, baseURL }) => {
  const ctx = await browser.newContext();
  await signInContext(ctx, baseURL!, (await createMember()).id);
  const page = await ctx.newPage();

  await page.goto("/miembros/sonidos");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Sin palabras, solo calma");
  await expect(page.getByText("Luz de despegue")).toHaveCount(0); // energising tracks are not "calm sounds"
  const media = page.waitForResponse((r) => r.url().includes("/api/media/meditaciones/fondo/rio"));
  await page.getByRole("button", { name: /Río sereno/ }).click();
  expect((await media).status()).toBe(200);
  await page.getByRole("radio", { name: "30 min" }).click();
  await expect(page.getByRole("radio", { name: "30 min" })).toHaveAttribute("aria-checked", "true");

  await page.goto("/miembros/respiraciones");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Tu respiración es tu ancla");
  await expect(page.locator("main").getByText("Disponible").first()).toBeVisible();

  await page.goto("/miembros/sesiones");
  await expect(page.getByRole("link", { name: "Escribir por WhatsApp" })).toHaveAttribute("href", /wa\.me\/50663120838/);
  await expect(page.getByText("Todavía no tienes sesiones")).toBeVisible();
  await ctx.close();
});
