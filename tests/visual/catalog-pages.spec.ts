/** Public catalogue pages: every URL in the sitemap answers, has one h1, a canonical URL and structured data. */
import { expect, test } from "@playwright/test";
import { LANDING } from "../../config/landing.ts";

test("sitemap lists every catalogue page and each one renders for search engines", async ({ request }) => {
  const xml = await (await request.get("/sitemap.xml")).text();
  const urls = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => new URL(m[1]!).pathname);
  const meditations = urls.filter((u) => u.startsWith("/meditaciones/"));
  const breathings = urls.filter((u) => u.startsWith("/respiraciones/"));
  expect(meditations).toHaveLength(19);
  expect(breathings).toHaveLength(22);
  for (const path of ["/meditaciones", "/respiraciones", ...meditations, ...breathings]) {
    const res = await request.get(path);
    expect(res.status(), path).toBe(200);
    const html = await res.text();
    expect(html.match(/<h1[\s>]/g)?.length, path).toBe(1);
    expect(html, path).toContain(`<link rel="canonical" href="http://localhost:3100${path}"`);
    expect(html, path).toContain('application/ld+json');
  }
  expect((await request.get("/meditaciones/no-existe")).status()).toBe(404);
});

test("from a detail page the visitor reaches the gift or the plans", async ({ page }) => {
  await page.goto("/meditaciones/gratitud-antes-de-abrir-los-ojos");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Gratitud antes de abrir los ojos");
  await page.getByRole("link", { name: LANDING.gift ? "Recibir mi regalo gratis" : "Ver los planes" }).click();
  await expect(page).toHaveURL(LANDING.gift ? /\/#regalo$/ : /\/#planes$/);

  await page.goto("/meditaciones/soltar-un-dolor-muy-grande");
  await expect(page.getByRole("heading", { name: "El recorrido" })).toBeVisible();
  await page.getByRole("link", { name: "Ver los planes" }).click();
  await expect(page).toHaveURL(/\/#planes$/);

  await page.goto("/");
  await page.getByRole("link", { name: "Conoce cada meditación en detalle" }).click();
  await expect(page).toHaveURL(/\/meditaciones$/);
});
