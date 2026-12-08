/** "¿Qué necesitas hoy?" and the meditation spaces (redesign 2026-12-06). */
import { expect, test } from "@playwright/test";
import { SPACES } from "../../content/spaces.ts";

test("the six needs open their spaces; only «Encontrando tu propósito» is free (Hellen, 2026-12-08)", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Comienza tu viaje" }).first().click();
  await expect(page).toHaveURL(/#que-necesitas$/);
  const cards = page.locator("#que-necesitas").getByRole("link");
  for (const s of SPACES) await expect(cards.filter({ hasText: s.need })).toHaveAttribute("href", `/espacios/${s.slug}`);

  // On the landing, only Manifestar shows a meditation by name.
  const needs = page.locator("#que-necesitas");
  await expect(needs.getByText("Gratis", { exact: true })).toHaveCount(1);
  await expect(needs.getByText("Encontrando tu propósito")).toBeVisible();

  await page.goto("/espacios/manifestar-mis-suenos");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Manifestar mis sueños");
  const free = page.getByRole("region", { name: "Manifestar", exact: true });
  await expect(free.getByText("Gratis", { exact: true })).toHaveCount(1);
  await expect(free.getByRole("img", { name: "Con un plan" })).toHaveCount(3);
  await expect(page.getByRole("button", { name: "Empezar", exact: true })).toBeVisible(); // the free one is selected

  // A space without a free meditation: everything with a plan.
  await page.goto("/espacios/sanar-mis-emociones");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Sanar mis emociones");
  const list = page.getByRole("region", { name: "Sanar", exact: true });
  await expect(list.getByText("Gratis", { exact: true })).toHaveCount(0);
  await expect(list.getByRole("img", { name: "Con un plan" })).toHaveCount(5);
  await expect(page.getByText("Se abren con cualquiera de los planes.")).toBeVisible();

  // A locked one reminds to subscribe and shows the way to the plans instead of the player.
  await list.getByRole("button", { name: /Sanando a mamá/ }).click();
  await expect(page).toHaveURL(/\?m=mama$/);
  const notice = page.getByRole("dialog", { name: "Esta meditación es parte de los planes" });
  await expect(notice.getByRole("link", { name: "Ver los planes" })).toHaveAttribute("href", "/#planes");
  await notice.getByRole("button", { name: "Ahora no" }).click();
  await expect(notice).toBeHidden();
  await expect(page.getByText("Esta meditación se abre con cualquiera de los planes")).toBeVisible();
  await expect(page.getByRole("button", { name: "Empezar", exact: true })).toHaveCount(0);
});

test("free sample: only its suggested music; the rest of the music asks for a plan", async ({ page }) => {
  await page.goto("/espacios/manifestar-mis-suenos?m=proposito");
  const select = page.getByRole("combobox", { name: "Música" });
  await expect(select).toHaveValue("campo");
  await expect(select.locator("option", { hasText: "con un plan" }).first()).toBeAttached();
  await select.selectOption("rio");
  const notice = page.getByRole("dialog", { name: "Esa música es parte de los planes" });
  await expect(notice).toBeVisible();
  await notice.getByRole("button", { name: "Ahora no" }).click();
  await expect(select).toHaveValue("campo");
  // Speed and "Directo a la meditación" from Hellen's player.
  await page.getByRole("button", { name: "1.5×" }).click();
  await expect(page.getByRole("button", { name: "1.5×" })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Directo a la meditación" }).click();
  await expect(page.getByRole("button", { name: "Directo a la meditación" })).toHaveAttribute("aria-pressed", "true");
});

test("server: free samples and their suggested music are open, the rest needs a plan", async ({ request }) => {
  for (const path of ["voz/proposito", "fondo/campo", "musica/proposito"]) {
    expect((await request.get(`/api/media/meditaciones/${path}`)).status(), path).toBe(200);
  }
  for (const path of ["voz/mama", "voz/angel", "musica/angel", "fondo/rio", "voz/gratitud", "voz/divino", "voz/volver"]) {
    expect((await request.get(`/api/media/meditaciones/${path}`)).status(), path).toBe(403);
  }
});

test("landing free trial plays without sign-up and invites to the plans", async ({ page }) => {
  await page.goto("/#gratis");
  const trial = page.locator("#gratis");
  await expect(trial.getByRole("heading", { name: "Encontrando tu propósito" })).toBeVisible();
  await trial.getByRole("button", { name: "Escuchar gratis" }).click();
  await expect(trial.getByRole("button", { name: "Empezar", exact: true })).toBeVisible();
  await expect(trial.getByRole("link", { name: "Desbloquea todas las meditaciones" }).first()).toHaveAttribute("href", "#planes");
});

test("if the browser cannot stream the audio directly, the player downloads it and still plays", async ({ page }) => {
  // Block the <audio> element's own requests (what happens when the signed link is refused).
  await page.route("**/api/media/meditaciones/**", (route) => (route.request().resourceType() === "media" ? route.abort() : route.continue()));
  const downloaded = page.waitForResponse((r) => r.url().includes("/api/media/meditaciones/voz/proposito") && r.request().resourceType() === "fetch");
  await page.goto("/espacios/manifestar-mis-suenos?m=proposito");
  await page.getByRole("button", { name: "Empezar", exact: true }).click();
  expect((await downloaded).status()).toBe(200);
  await expect(page.getByRole("button", { name: "Pausar" })).toBeVisible({ timeout: 10_000 });
  await expect(page.getByText("No se pudo cargar el audio")).toHaveCount(0);
});
