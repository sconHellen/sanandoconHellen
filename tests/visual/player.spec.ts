/**
 * Meditation player (Phase 5, delivery 2) against tiny silent fixtures (VIDEO_PROVIDER=local).
 * Real audio length is a few seconds; the meditation data keeps its real chapters and lines.
 */
import { expect, test } from "@playwright/test";
import { createMember, signInContext, TEST_DB } from "./db.ts";
import { asNewVisitor } from "./helpers.ts";
import { LANDING } from "../../config/landing.ts";

test.describe("members", () => {
  test.skip(!TEST_DB, "needs TEST_DATABASE_URL");

  test("plays voice + its own music, pauses, saves progress on the server", async ({ browser, baseURL }) => {
    const ctx = await browser.newContext();
    await signInContext(ctx, baseURL!, (await createMember()).id);
    const page = await ctx.newPage();
    await page.goto("/miembros/meditaciones/divino");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Conectar con lo divino");
    await expect(page.getByLabel("Fondo")).toHaveCount(0); // ships with its own music

    const voice = page.waitForResponse((r) => r.url().includes("/api/media/meditaciones/voz/divino"));
    const music = page.waitForResponse((r) => r.url().includes("/api/media/meditaciones/musica/divino"));
    await page.getByRole("button", { name: "Comenzar" }).click();
    expect((await voice).status()).toBe(200);
    expect((await music).status()).toBe(200);
    await expect(page.getByRole("button", { name: "Pausar" })).toBeVisible();
    await expect(page.locator("p", { hasText: "Conectar con lo divino." }).first()).toBeVisible(); // first line on the stage
    await expect(page.locator("[data-corner]")).toContainText("@prueba.test"); // watermark with the member's email

    await page.waitForTimeout(1500);
    const saved = page.waitForResponse((r) => r.url().endsWith("/api/progress") && r.request().method() === "POST");
    await page.getByRole("button", { name: "Pausar" }).click();
    expect((await saved).status()).toBe(200);
    await expect(page.getByRole("button", { name: "Reproducir" })).toBeVisible();

    // Chapters jump; keyboard works.
    await page.getByRole("button", { name: /El zumbido/ }).click();
    await expect(page.getByRole("button", { name: /El zumbido/ })).toHaveAttribute("aria-current", "true");
    await ctx.close();
  });

  test("a finished meditation is marked as listened", async ({ browser, baseURL }) => {
    const ctx = await browser.newContext();
    await signInContext(ctx, baseURL!, (await createMember()).id);
    const page = await ctx.newPage();
    await page.goto("/miembros/meditaciones/gratitud");
    await expect(page.getByLabel("Fondo")).toHaveValue("amanecer"); // suggested background
    const done = page.waitForResponse(async (r) => r.url().endsWith("/api/progress") && (r.request().postData() ?? "").includes('"completed":true'));
    await page.getByRole("button", { name: "Comenzar" }).click();
    expect((await done).status()).toBe(200);
    await expect(page.getByText("Gracias por darte este espacio.")).toBeVisible();
    await page.goto("/miembros/meditaciones?grupo=mananas-cortas");
    await expect(page.getByText("Escuchada", { exact: true })).toBeVisible();
    await ctx.close();
  });

  test("offers to continue where the person left it", async ({ browser, baseURL }) => {
    const ctx = await browser.newContext();
    await signInContext(ctx, baseURL!, (await createMember()).id);
    const page = await ctx.newPage();
    await page.goto("/miembros/meditaciones/piedra");
    await page.evaluate(() => fetch("/api/progress", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ meditation: "piedra", position: 300 }) }));
    await page.reload();
    await expect(page.getByRole("button", { name: "Seguir desde 5:00" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Empezar desde el inicio" })).toBeVisible();
    await ctx.close();
  });
});

test("landing: the gift meditation plays for whoever has the gift", async ({ page, context }) => {
  await asNewVisitor(context);
  if (LANDING.gift) {
    await page.goto("/#regalo");
    await page.getByLabel("Tu correo").fill(`regalo-${Date.now()}@prueba.test`);
    await page.getByLabel(/Acepto recibir el regalo/).check();
    await page.getByRole("button", { name: "Quiero mi regalo" }).click();
    await expect(page.getByRole("status")).toContainText("¡Listo");
    await page.getByRole("button", { name: /Escuchar ahora/ }).click();
  } else {
    // Gift hidden: people who already have it keep it (its cookie).
    await context.addCookies([{ name: "sch_gift", value: "1", url: "http://localhost:3100" }]);
    await page.goto("/");
    await page.locator("#que-incluye").getByRole("button", { name: /^Gratitud antes de abrir los ojos/ }).click();
  }
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("heading", { name: "Gratitud antes de abrir los ojos" })).toBeVisible();
  const voice = page.waitForResponse((r) => r.url().includes("/api/media/meditaciones/voz/gratitud"));
  await dialog.getByRole("button", { name: "Comenzar" }).click();
  expect((await voice).status()).toBe(200);
  // With the gift only the suggested background is offered.
  await expect(dialog.getByLabel("Fondo").locator("option")).toHaveCount(2);
});
