/** Espacio para respirar (redesign 2026-12-06): the square breathing is free without sign-up; the rest needs a plan. */
import { expect, test, type Page } from "@playwright/test";

const catalog = (page: Page) => page.locator("main");
const item = (page: Page, name: string) => catalog(page).getByRole("button", { name: new RegExp(`^${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`) });
const dialog = (page: Page) => page.getByRole("dialog");
const open = (page: Page) => page.goto("/espacios/respirar");

test.describe("breathing space", () => {
  test("22 techniques; only the square breathing is open without a plan", async ({ page }) => {
    await open(page);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Tu respiración es tu ancla");
    await expect(catalog(page).locator("li")).toHaveCount(22);
    await expect(item(page, "Respiración cuadrada")).toContainText("Disponible");
    await expect(catalog(page).getByText("Disponible")).toHaveCount(1);
    for (const name of ["Respiración reducida", "Respiración de fuego", "Respiración triángulo", "Respiración del zumbido"]) {
      await expect(catalog(page).getByText(name, { exact: true })).toBeVisible();
    }
  });

  test("a locked breathing reminds to subscribe; its details stay behind and the plan link closes everything", async ({ page }) => {
    await open(page);
    await item(page, "Respiración 4 · 7 · 8").click();
    const notice = page.getByRole("dialog", { name: "Esta respiración es parte de los planes" });
    await expect(notice).toBeVisible();
    await notice.getByRole("button", { name: "Ahora no" }).click();
    await expect(notice).toBeHidden();
    await expect(dialog(page).getByRole("heading", { name: "Respiración 4 · 7 · 8" })).toBeVisible();
    await expect(dialog(page).getByText(/Andrew Weil/)).toBeVisible();
    // The player's own button brings the reminder back; "Ver los planes" closes both and goes to the plans.
    await dialog(page).getByRole("button", { name: "Ábrela con un plan" }).click();
    await notice.getByRole("link", { name: "Ver los planes" }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(page).toHaveURL(/\/#planes$/);
  });

  test("in the free breathing, a music that needs a plan reminds to subscribe and keeps the current one", async ({ page }) => {
    await open(page);
    await item(page, "Respiración cuadrada").click();
    const select = dialog(page).getByLabel("Fondo");
    const before = await select.inputValue();
    const locked = await select.locator("option", { hasText: "con un plan" }).first().getAttribute("value");
    await select.selectOption(locked!);
    const notice = page.getByRole("dialog", { name: "Esa música es parte de los planes" });
    await expect(notice).toBeVisible();
    await notice.getByRole("button", { name: "Ahora no" }).click();
    await expect(select).toHaveValue(before);
  });

  test("the dialog closes with Escape and with the close button", async ({ page }) => {
    await open(page);
    await item(page, "La vela").click();
    await page.keyboard.press("Escape"); // closes the reminder first
    await expect(dialog(page)).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(dialog(page)).toBeHidden();
    await item(page, "La vela").click();
    await page.getByRole("button", { name: "Ahora no" }).click();
    await dialog(page).getByRole("button", { name: "Cerrar" }).click();
    await expect(dialog(page)).toBeHidden();
  });

  test("the fire breathing shows its safety warning", async ({ page }) => {
    await open(page);
    await item(page, "Respiración de fuego").click();
    await page.getByRole("button", { name: "Ahora no" }).click();
    await expect(dialog(page).getByText(/No se recomienda en el embarazo/)).toBeVisible();
  });

  test("player controls follow the reference rules", async ({ page }) => {
    await open(page);
    await item(page, "Respiración cuadrada").click();
    const d = dialog(page);
    await d.getByRole("button", { name: "10 min" }).click();
    await expect(d.getByRole("button", { name: "10 min" })).toHaveAttribute("aria-pressed", "true");
    await expect(d.getByText("10:00")).toBeVisible();
    await expect(d.locator("#bgsel option", { hasText: "Mañana que baila" })).toHaveCount(0); // calming: no energetic songs
  });

  test("media access is enforced by the server: free sample open, the rest needs a plan", async ({ request }) => {
    expect((await request.get("/api/media/respiraciones/originales/intros-v5.mp3")).status()).toBe(404);
    expect((await request.get("/api/media/respiraciones/intro/no-existe")).status()).toBe(404);
    for (const path of ["palabras", "cierre", "intro/cuadrada", "fondo/rio"]) {
      const res = await request.get(`/api/media/respiraciones/${path}`);
      expect(res.status(), path).toBe(200);
      expect(res.headers()["content-type"]).toBe("audio/mpeg");
      expect(res.headers()["cache-control"]).toContain("no-store");
    }
    expect((await request.get("/api/media/respiraciones/intro/478")).status()).toBe(403);
    expect((await request.get("/api/media/respiraciones/fondo/seda")).status()).toBe(403);
  });

  test("the square breathing plays in the dialog without sign-up", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await open(page);
    await item(page, "Respiración cuadrada").click();
    const d = dialog(page);
    await d.getByRole("button", { name: "Empezar" }).click();
    await expect(d.getByText("Escucha la explicación")).toBeVisible({ timeout: 10_000 });
    await d.getByRole("button", { name: "Saltar intro" }).click();
    await expect(d.getByText("Inhala", { exact: true })).toBeVisible({ timeout: 10_000 });
    await d.getByRole("button", { name: "Pausar" }).click();
    await expect(d.getByRole("button", { name: "Continuar" })).toBeVisible();
    await d.getByRole("button", { name: "Terminar" }).click();
    await expect(d.getByText("Gracias por darte este momento")).toBeVisible();
    expect(errors).toEqual([]);
  });
});
