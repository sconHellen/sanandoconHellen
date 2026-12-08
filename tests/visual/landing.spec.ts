import { expect, test } from "@playwright/test";
import { asNewVisitor } from "./helpers";
import { LANDING } from "../../config/landing.ts";
import { TELEGRAM_CIRCLE_URL } from "../../config/contact.ts";
import { STORE } from "../../config/store.ts";

test.describe("landing", () => {
  test("landing: hero, needs, free trial, plans, store, Hellen and testimonials", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator("h1")).toHaveText(/Una mente en calma\.\s*Una vida más ligera\./);
    await expect(page.getByText(/19 meditaciones · 22 respiraciones · A tu ritmo, 24\/7/)).toBeVisible();
    const headings = await page.locator("main h2").allInnerTexts();
    expect(headings).toEqual([
      "¿Qué necesitas hoy?",
      "Escucha la voz de Hellen",
      "Elige cómo quieres acompañarte",
      ...(STORE.some((i) => i.visible) ? ["Tienda de experiencias"] : []),
      "Conoce a Hellen",
      "Lo que dicen quienes ya lo vivieron",
      ...(LANDING.gift ? ["Empieza gratis: una respiración y una meditación"] : []),
      ...(LANDING.faq ? ["Preguntas frecuentes"] : []),
    ]);
    // Header: Explorar · Planes · Mi espacio
    const nav = page.getByRole("navigation", { name: "Principal" });
    await expect(nav.getByRole("link", { name: "Explorar" })).toHaveAttribute("href", "/#que-necesitas");
    await expect(page.getByRole("link", { name: "Mi espacio" }).first()).toHaveAttribute("href", "/miembros");
    // Store: hidden while nothing is for sale (2026-12-08: Premium includes the personalised one).
    await expect(page.locator("#tienda li")).toHaveCount(STORE.filter((i) => i.visible).length);
    // Removed at Hellen's request (2026-12-08).
    await expect(page.locator("#plataforma")).toHaveCount(0);
    // Premium = Basic + personalised meditation (extras wait for Hellen).
    // Plans as Hellen proposed (2026-12-08); Telegram extras wait for the group link.
    await expect(page.locator("#planes article").first().getByRole("heading", { name: "Bienestar" })).toBeVisible();
    await expect(page.locator("#planes").getByText("Todo lo incluido en Bienestar, más:")).toBeVisible();
    await expect(page.locator("#planes").getByText("12 meditaciones personalizadas con el plan anual")).toBeVisible();
    await expect(page.locator("#planes").getByText("Círculo de Bienestar exclusivo en Telegram")).toHaveCount(LANDING.premiumExtras || TELEGRAM_CIRCLE_URL ? 1 : 0);
  });

  test("testimonials carousel and social links", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/#testimonios");
    const carousel = page.getByRole("region", { name: "Experiencias reales" });
    await expect(carousel.locator("blockquote")).toHaveCount(3);
    await expect(carousel.getByText(/Susana/)).toHaveCount(1);
    await expect(carousel.getByText(/Enoc/)).toHaveCount(1);
    const prev = carousel.getByRole("button", { name: "Testimonio anterior" });
    await expect(prev).toBeDisabled();
    await carousel.getByRole("button", { name: "Testimonio siguiente" }).click();
    await expect(carousel.getByRole("button", { name: "Ver testimonio 2" })).toHaveAttribute("aria-current", "true");
    await expect(prev).toBeEnabled();
    const social = page.getByRole("navigation", { name: "Redes sociales" });
    await expect(social.getByRole("link", { name: "Instagram" })).toHaveAttribute("href", "https://www.instagram.com/sanandocon_hellen/");
    await expect(social.getByRole("link", { name: "TikTok" })).toHaveAttribute("href", "https://www.tiktok.com/@sanandocon_hellen");
    await expect(social.getByRole("link", { name: "YouTube" })).toHaveAttribute("href", /UCGCJEaTp1mQ5uAe9R4vn28A/);
  });

  test("no console errors (CSP, hydration)", async ({ page }) => {
    const errors: string[] = [];
    page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto("/");
    await page.waitForLoadState("networkidle");
    expect(errors).toEqual([]);
  });

  test("gift form validates, then unlocks the gifts", async ({ page }) => {
    test.skip(!LANDING.gift, "gift hidden in config/landing.ts");
    await asNewVisitor(page.context());
    await page.goto("/#regalo");
    await page.getByLabel("Tu correo").fill("no-es-correo");
    await page.getByRole("button", { name: "Quiero mi regalo" }).click();
    await expect(page.getByText("Escribe un correo válido para abrir tu regalo.")).toBeVisible();
    await expect(page.getByText("Necesitamos tu consentimiento")).toBeVisible();

    await page.getByLabel("Tu nombre").fill("Ana");
    await page.getByLabel("Tu correo").fill(`ana+${Date.now()}@correo.com`);
    await page.getByLabel(/Acepto recibir el regalo/).check();
    await page.getByRole("button", { name: "Quiero mi regalo" }).click();
    await expect(page.getByRole("status")).toContainText("¡Listo, Ana!");
    await expect(page.getByText("Se abre con tu correo")).toHaveCount(0);
  });

  test("gift form works without JavaScript", async ({ browser, baseURL }) => {
    test.skip(!LANDING.gift, "gift hidden in config/landing.ts");
    const context = await browser.newContext({ javaScriptEnabled: false });
    await asNewVisitor(context);
    const page = await context.newPage();
    await page.goto(`${baseURL}/`);
    await page.getByLabel("Tu correo").fill(`sinjs+${Date.now()}@correo.com`);
    await page.getByLabel(/Acepto recibir el regalo/).check();
    await page.getByRole("button", { name: "Quiero mi regalo" }).click();
    await expect(page.getByText("Ya puedes disfrutar tus dos regalos")).toBeVisible();
    await expect(page.getByText("te los enviamos a tu correo")).toHaveCount(0);
    await context.close();
  });

  test("plans switch between yearly and monthly prices", async ({ page }) => {
    await page.goto("/#planes");
    const basic = page.locator("#planes article").first();
    const premium = page.locator("#planes article").nth(1);
    const visible = (card: typeof basic, text: string) => card.getByText(text, { exact: true });

    await expect(visible(basic, "4,08")).toBeVisible();
    await expect(basic.getByText("49 USD facturados al año · ahorras 48 %")).toBeVisible();
    await expect(premium.getByText("149 USD facturados al año · ahorras 16 %")).toBeVisible();

    await page.getByText("Pago mensual").click();
    await expect(visible(basic, "7,90")).toBeVisible();
    await expect(visible(premium, "14,90")).toBeVisible();
    await expect(visible(basic, "4,08")).toBeHidden();

    // Keyboard: arrow keys move between the native radios.
    await page.getByLabel("Pago mensual").focus();
    await page.keyboard.press("ArrowRight");
    await expect(visible(premium, "12,42")).toBeVisible();
  });

  test("structured data is valid JSON with the required types", async ({ page }) => {
    await page.goto("/");
    const raw = await page.locator('script[type="application/ld+json"]').textContent();
    const data = JSON.parse(raw ?? "{}");
    const types = data["@graph"].map((n: { "@type": string }) => n["@type"]);
    expect(types).toEqual(["Organization", "Person", "Product", ...(LANDING.faq ? ["FAQPage"] : [])]);
    const offers = data["@graph"][2].offers.map((o: { price: string }) => o.price);
    expect(offers).toEqual(["7.90", "49.00", "14.90", "149.00"]);
  });

  test("SEO basics: meta, canonical, OG, sitemap, robots", async ({ page, request }) => {
    await page.goto("/");
    await expect(page.locator('meta[name="description"]')).toHaveAttribute("content", /Meditaciones y respiraciones guiadas/);
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", /^https?:\/\/[^/]+\/?$/);
    await expect(page.locator('meta[property="og:image"]')).toHaveAttribute("content", /hellen-cuencos/);
    expect((await request.get("/sitemap.xml")).status()).toBe(200);
    const robots = await (await request.get("/robots.txt")).text();
    expect(robots).toContain("Disallow: /miembros");
  });

  test("legal placeholder pages exist and are noindex", async ({ page }) => {
    for (const doc of ["terminos", "privacidad", "cookies"]) {
      const res = await page.goto(`/legal/${doc}`);
      expect(res?.status()).toBe(200);
      await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
    }
    expect((await page.goto("/legal/otra"))?.status()).toBe(404);
  });
});
