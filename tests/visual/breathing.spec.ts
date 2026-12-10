/** Espacio para respirar (redesign 2026-12-06): the square breathing is free without sign-up; the rest needs a plan. */
import { expect, test, type Page } from "@playwright/test";

const player = (page: Page) => page.getByRole("region", { name: "Reproductor de respiraciones" });
const list = (page: Page) => page.getByRole("region", { name: "Las respiraciones" });
const item = (page: Page, name: string) => list(page).getByRole("button", { name: new RegExp(`^${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`) });
const open = (page: Page) => page.goto("/espacios/respirar");

// Same "Espacio para respirar" as Mi espacio (2026-12-08): one player, the 22 techniques below.
test.describe("breathing space", () => {
  test("22 techniques; only the square breathing is open without a plan", async ({ page }) => {
    await open(page);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Espacio para respirar");
    await expect(list(page).getByRole("button")).toHaveCount(22);
    await expect(list(page).getByText("Con un plan", { exact: true })).toHaveCount(21);
    await expect(item(page, "Respiración cuadrada")).not.toContainText("Con un plan");
    await expect(player(page).getByRole("button", { name: "Empezar", exact: true })).toBeVisible();
  });

  test("a locked breathing reminds to subscribe; its details stay and the plan link goes to the plans", async ({ page }) => {
    await open(page);
    await item(page, "Respiración 4 · 7 · 8").click();
    const notice = page.getByRole("dialog", { name: "Esta respiración es parte de los planes" });
    await expect(notice).toBeVisible();
    await notice.getByRole("button", { name: "Ahora no" }).click();
    await expect(notice).toBeHidden();
    await expect(player(page).getByRole("heading", { name: "Respiración 4 · 7 · 8" })).toBeVisible();
    await expect(player(page).getByText(/Andrew Weil/)).toBeVisible();
    await player(page).getByRole("button", { name: "Ábrela con un plan" }).click();
    await notice.getByRole("link", { name: "Ver los planes" }).click();
    await expect(page).toHaveURL(/\/#planes$/);
  });

  test("in the free breathing, a music that needs a plan reminds to subscribe and keeps the current one", async ({ page }) => {
    await open(page);
    const select = player(page).getByLabel("Fondo");
    const before = await select.inputValue();
    const locked = await select.locator("option", { hasText: "con un plan" }).first().getAttribute("value");
    await select.selectOption(locked!);
    const notice = page.getByRole("dialog", { name: "Esa música es parte de los planes" });
    await expect(notice).toBeVisible();
    await notice.getByRole("button", { name: "Ahora no" }).click();
    await expect(select).toHaveValue(before);
  });

  test("the reminder closes with Escape", async ({ page }) => {
    await open(page);
    await item(page, "La vela").click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);
  });

  test("the fire breathing shows its safety warning", async ({ page }) => {
    await open(page);
    await item(page, "Respiración de fuego").click();
    await page.getByRole("button", { name: "Ahora no" }).click();
    await expect(player(page).getByText(/No se recomienda en el embarazo/)).toBeVisible();
  });

  test("player controls follow the reference rules", async ({ page }) => {
    await open(page);
    const p = player(page);
    await p.getByRole("button", { name: "10 min" }).click();
    await expect(p.getByRole("button", { name: "10 min" })).toHaveAttribute("aria-pressed", "true");
    await expect(p.getByText("10:00")).toBeVisible();
    await expect(p.locator("#bgsel option", { hasText: "Mañana que baila" })).toHaveCount(0); // calming: no energetic songs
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

  test("the square breathing plays without sign-up", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await open(page);
    const d = player(page);
    await d.getByRole("button", { name: "Empezar" }).click();
    // Hellen's gentle care notice (2026-12-10), which can be hidden for this practice.
    const care = page.getByRole("dialog", { name: "Respiración cuadrada" });
    await expect(care).toContainText("Escucha a tu cuerpo");
    await care.getByLabel("No volver a mostrar en esta práctica").check();
    await care.getByRole("button", { name: "▶ Empezar" }).click();
    await expect(d.getByText("Escucha la explicación")).toBeVisible({ timeout: 10_000 });
    await d.getByRole("button", { name: "Saltar intro" }).click();
    await expect(d.getByText("Inhala", { exact: true })).toBeVisible({ timeout: 10_000 });
    await d.getByRole("button", { name: "Pausar" }).click();
    await expect(d.getByRole("button", { name: "Continuar" })).toBeVisible();
    await d.getByRole("button", { name: "Terminar" }).click();
    await expect(d.getByText("Gracias por darte este momento")).toBeVisible();
    await page.reload();
    await player(page).getByRole("button", { name: "Empezar" }).click();
    await expect(player(page).getByText("Escucha la explicación")).toBeVisible({ timeout: 10_000 });
    await expect(page.getByRole("dialog", { name: "Respiración cuadrada" })).toBeHidden();
    expect(errors).toEqual([]);
  });
});
