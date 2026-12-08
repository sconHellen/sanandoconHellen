/** The personal page (decision of 2026-12-02): everything on one page + "Mi plan". */
import { expect, test } from "@playwright/test";
import { createMember, signInContext, TEST_DB, testDb } from "./db.ts";
import * as schema from "../../db/schema.ts";

test.skip(!TEST_DB, "needs TEST_DATABASE_URL");

test("everything unlocked on one page; progress saved on the server shows up", async ({ browser, baseURL }) => {
  const ctx = await browser.newContext();
  const m = await createMember();
  await testDb().insert(schema.subscriptions).values({ userId: m.id, planKey: "basic_yearly", tier: "basic", period: "yearly", status: "active", hotmartSubscriberCode: `B-${m.id}` });
  await signInContext(ctx, baseURL!, m.id);
  const page = await ctx.newPage();

  await page.goto("/miembros");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Mi espacio");
  // Same header as the landing, with the personal sections and "Salir".
  await expect(page.getByRole("navigation", { name: "Principal" }).getByRole("link", { name: "Mi plan" })).toHaveAttribute("href", "/miembros#mi-plan");
  await expect(page.getByRole("button", { name: "Salir" }).first()).toBeVisible();

  const meditations = page.locator("#meditaciones");
  // Hellen's "Espacio para meditar": six spaces, every meditation in its own.
  await expect(meditations.getByRole("heading", { name: "Espacio para meditar" })).toBeVisible();
  await expect(meditations.locator("a[href^='/miembros/meditaciones/']")).toHaveCount(19);
  await expect(meditations.getByText("Manifestar", { exact: true })).toBeVisible();
  await expect(page.locator("#respiraciones")).toBeHidden();
  await meditations.getByRole("button", { name: "Respirar" }).click();
  await expect(page.locator("#respiraciones li")).toHaveCount(22);
  await expect(page.locator("#respiraciones").getByText("Disponible").first()).toBeVisible();
  await expect(page.locator("#sonidos").getByRole("button", { name: /Río sereno/ })).toBeVisible();
  await meditations.getByRole("button", { name: "Meditar" }).click();

  // Mi plan: Basic → invitation to Premium.
  const plan = page.locator("#mi-plan");
  await expect(plan.getByRole("heading", { name: "Plan Bienestar" })).toBeVisible();
  await expect(plan.getByText("Pasa a Premium")).toBeVisible();

  // Progress (the player calls this endpoint).
  await meditations.getByRole("link", { name: /Soltar un dolor muy grande/ }).click();
  await expect(page).toHaveURL(/\/miembros\/meditaciones\/piedra$/);
  const save = (position: number) =>
    page.evaluate(async (p) => (await fetch("/api/progress", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ meditation: "piedra", position: p }) })).status, position);
  expect(await save(300)).toBe(200);
  await page.goto("/miembros");
  await expect(page.getByRole("heading", { name: "Retomar donde lo dejaste" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Continuar" }).first()).toHaveAttribute("href", "/miembros/meditaciones/piedra");
  expect(await save(720)).toBe(200);
  await page.goto("/miembros");
  await expect(meditations.getByRole("link", { name: /Soltar un dolor muy grande.*Escuchada/ })).toBeVisible();

  const bad = await ctx.request.post("/api/progress", { headers: { Origin: "https://otro.example" }, data: { meditation: "piedra", position: 1 } });
  expect(bad.status()).toBe(403);
  await ctx.close();
});

test("old tab links land on the right section", async ({ browser, baseURL }) => {
  const ctx = await browser.newContext();
  await signInContext(ctx, baseURL!, (await createMember()).id);
  const page = await ctx.newPage();
  for (const [path, hash] of [["meditaciones", "meditaciones"], ["respiraciones", "respiraciones"], ["sonidos", "sonidos"], ["sesiones", "mi-plan"]]) {
    await page.goto(`/miembros/${path}`);
    await expect(page).toHaveURL(new RegExp(`/miembros#${hash}$`));
  }
  await ctx.close();
});

test("without a plan: locked, the player page closed, and the plans to choose from", async ({ browser, baseURL }) => {
  const ctx = await browser.newContext();
  await signInContext(ctx, baseURL!, (await createMember({ keys: [] })).id);
  const page = await ctx.newPage();
  await page.goto("/miembros");
  await expect(page.locator("#meditaciones").getByText("· con tu plan")).toHaveCount(19);
  await expect(page.getByText("Los sonidos se abren con tu plan")).toBeVisible();
  await expect(page.locator("#mi-plan").getByRole("heading", { name: "Elige cómo quieres acompañarte" }).or(page.locator("#mi-plan").getByText("Pago anual"))).toBeVisible();
  await page.goto("/miembros/meditaciones/piedra");
  await expect(page).toHaveURL(/\/miembros#mi-plan$/);
  await ctx.close();
});

test("sounds play one at a time with a sleep timer", async ({ browser, baseURL }) => {
  const ctx = await browser.newContext();
  await signInContext(ctx, baseURL!, (await createMember()).id);
  const page = await ctx.newPage();
  await page.goto("/miembros#sonidos");
  await expect(page.getByText("Luz de despegue")).toHaveCount(0); // energising tracks are not "calm sounds"
  const media = page.waitForResponse((r) => r.url().includes("/api/media/meditaciones/fondo/rio"));
  await page.getByRole("button", { name: /Río sereno/ }).click();
  expect((await media).status()).toBe(200);
  await page.getByRole("radio", { name: "30 min" }).click();
  await expect(page.getByRole("radio", { name: "30 min" })).toHaveAttribute("aria-checked", "true");
  await ctx.close();
});
