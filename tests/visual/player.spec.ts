/**
 * Meditation player (Phase 5, delivery 2) against tiny silent fixtures (VIDEO_PROVIDER=local).
 * Real audio length is a few seconds; the meditation data keeps its real chapters and lines.
 */
import { expect, test } from "@playwright/test";
import { createMember, signInContext, TEST_DB } from "./db.ts";

test.describe("members", () => {
  test.skip(!TEST_DB, "needs TEST_DATABASE_URL");

  test("plays voice + the suggested song or its own music, shows its scene, pauses, saves progress", async ({ browser, baseURL }) => {
    const ctx = await browser.newContext();
    await signInContext(ctx, baseURL!, (await createMember()).id);
    const page = await ctx.newPage();
    const scene = page.waitForResponse((r) => r.url().endsWith("/api/escenas/divino"));
    await page.goto("/miembros/meditaciones/divino");
    // Hellen's space design: the space is the title, the meditation is in the information.
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Espacio divino");
    await expect(page.getByRole("heading", { level: 2, name: "Conectar con lo divino" })).toBeVisible();
    expect((await scene).status()).toBe(200);
    await expect(page.locator("iframe[title='Escena']")).toHaveAttribute("sandbox", "allow-scripts");
    const music = page.locator("select");
    await expect(music).toHaveValue("cuencos"); // suggested song

    const voice = page.waitForResponse((r) => r.url().includes("/api/media/meditaciones/voz/divino"));
    const song = page.waitForResponse((r) => r.url().includes("/api/media/meditaciones/fondo/cuencos"));
    await page.getByRole("button", { name: "Empezar" }).click();
    expect((await voice).status()).toBe(200);
    expect((await song).status()).toBe(200);
    await expect(page.getByRole("button", { name: "Pausar" })).toBeVisible();
    await expect(page.locator("[aria-live='polite']")).toContainText("Conectar con lo divino"); // first line on the stage
    await expect(page.locator("[data-corner]")).toHaveText("© Sanando con Hellen · Ana"); // watermark with the member's name, not the email
    // The rights notice flashes for about a second, then goes.
    await expect(page.getByRole("note")).toContainText("uso personal de Ana");
    await expect(page.getByRole("note")).toHaveCount(0, { timeout: 2_500 });

    // Her own synced music is still there to choose.
    const own = page.waitForResponse((r) => r.url().includes("/api/media/meditaciones/musica/divino"));
    await music.selectOption("own");
    expect((await own).status()).toBe(200);

    await page.waitForTimeout(1500);
    const saved = page.waitForResponse((r) => r.url().endsWith("/api/progress") && r.request().method() === "POST");
    await page.getByRole("button", { name: "Pausar" }).click();
    expect((await saved).status()).toBe(200);
    await expect(page.getByRole("button", { name: "Continuar" })).toBeVisible();

    // The other meditations of the space, the current one marked.
    await expect(page.getByRole("link", { name: /Conectar con lo divino/ })).toHaveAttribute("aria-current", "true");
    await expect(page.getByRole("link", { name: /Tu ángel de la guarda/ })).toHaveAttribute("href", "/miembros/meditaciones/angel");
    await ctx.close();
  });

  test("a finished meditation is marked as listened", async ({ browser, baseURL }) => {
    const ctx = await browser.newContext();
    await signInContext(ctx, baseURL!, (await createMember()).id);
    const page = await ctx.newPage();
    await page.goto("/miembros/meditaciones/gratitud");
    await expect(page.locator("select")).toHaveValue("amanecer"); // suggested song
    const done = page.waitForResponse(async (r) => r.url().endsWith("/api/progress") && (r.request().postData() ?? "").includes('"completed":true'));
    await page.getByRole("button", { name: "Empezar" }).click();
    expect((await done).status()).toBe(200);
    await expect(page.getByText("Gracias por darte este momento")).toBeVisible();
    await page.goto("/miembros/meditaciones?grupo=mananas-cortas");
    await expect(page.getByRole("link", { name: /Gratitud antes de abrir los ojos.*Escuchada/ })).toBeVisible();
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
    await expect(page.getByRole("button", { name: "Desde el inicio" })).toBeVisible();
    await ctx.close();
  });
});

test("scenes: locked without a plan, free samples open, isolated and frameable only by the site", async ({ request }) => {
  expect((await request.get("/api/escenas/escalera")).status()).toBe(403);
  expect((await request.get("/api/escenas/no-existe")).status()).toBe(404);
  expect((await request.get("/api/escenas/gratitud")).status()).toBe(403); // free until 2026-12-08
  expect((await request.get("/api/escenas/proposito")).status()).toBe(403); // free until 2026-12-28
  const free = await request.get("/api/escenas/amor"); // the free one by default (Sanar)
  expect(free.status()).toBe(200);
  expect(free.headers()["content-security-policy"]).toContain("sandbox allow-scripts");
  expect(free.headers()["x-frame-options"]).toBe("SAMEORIGIN");
  // The rest of the site still refuses to be framed.
  expect((await request.get("/")).headers()["x-frame-options"]).toBe("DENY");
});
