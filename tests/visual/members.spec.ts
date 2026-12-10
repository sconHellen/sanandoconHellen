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
  // Hellen's "Espacio para respirar": the player and the 22 techniques, chosen in place.
  const resp = page.locator("#respiraciones");
  await expect(resp.getByRole("heading", { name: "Espacio para respirar" })).toBeVisible();
  await expect(resp.locator("button[aria-current]")).toHaveCount(22);
  await expect(resp.getByText("Con un plan", { exact: true })).toHaveCount(0);
  await resp.getByRole("button", { name: /Respiración 4 · 7 · 8/ }).click();
  await expect(resp.getByRole("heading", { level: 3, name: "Respiración 4 · 7 · 8" })).toBeVisible();
  await expect(resp.getByRole("button", { name: /Respiración 4 · 7 · 8/ })).toHaveAttribute("aria-current", "true");
  await expect(resp.getByRole("button", { name: "Empezar", exact: true })).toBeVisible();
  await expect(page.locator("#sonidos").getByRole("button", { name: /Río sereno/ })).toBeVisible();
  await meditations.getByRole("button", { name: "Meditar" }).click();

  // Mi plan: Basic → invitation to Premium.
  const plan = page.locator("#mi-plan");
  await expect(plan.getByRole("heading", { name: "Plan Bienestar" })).toBeVisible();
  await expect(plan.getByText("Pasa a Premium")).toBeVisible();
  // …or just a personalised meditation, through the same consent screen.
  await expect(plan.getByText("¿O prefieres solo una meditación personalizada?")).toBeVisible();
  await expect(plan.getByRole("link", { name: "1 meditación · 25 USD" })).toHaveAttribute("href", "/antes-de-pagar/custom_meditation");
  await expect(plan.getByRole("link", { name: "Paquete de 3 · 65 USD" })).toHaveAttribute("href", "/antes-de-pagar/custom_pack");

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
  await page.locator("#meditaciones").getByRole("button", { name: "Respirar" }).click();
  await expect(page.locator("#respiraciones").getByText("Con un plan", { exact: true })).toHaveCount(21); // the free one stays open
  await expect(page.getByText("Los sonidos se abren con tu plan")).toBeVisible();
  await expect(page.locator("#mi-plan").getByRole("heading", { name: "Anual Premium" })).toBeVisible();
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
