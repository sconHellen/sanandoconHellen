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
    // "Conoce a Hellen" as Hellen proposed (2026-12-08): her story, the quote and the way to the free sample.
    const hellen = page.locator("#hellen");
    await expect(hellen.getByRole("img", { name: "Hellen tocando cuencos tibetanos" })).toBeVisible();
    await expect(hellen.getByRole("listitem")).toHaveText(["Profesora de yoga", "Sonoterapeuta certificada en Ecuador", "Desde Costa Rica"]);
    await expect(hellen.getByText("Solo necesitas regalarte un momento para ti.", { exact: false })).toBeVisible();
    await expect(hellen.getByRole("link", { name: "Escucha una meditación gratis" })).toHaveAttribute("href", "#gratis");
    // Plans as Hellen proposed (second proposal, 2026-12-08); Telegram perks wait for the group link.
    const planNames = page.locator("#planes article h3");
    await expect(planNames).toHaveText(["Mensual", "Anual Bienestar", "Anual Premium"]);
    await expect(page.locator("#planes").getByText("Todo lo del plan Bienestar")).toBeVisible();
    await expect(page.locator("#planes").getByText("3 meditaciones personalizadas al año")).toBeVisible();
    await expect(page.locator("#planes").getByText("Grupo privado de Telegram con novedades")).toHaveCount(LANDING.premiumExtras || TELEGRAM_CIRCLE_URL ? 2 : 0);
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

  test("plans: three plans, the personalised meditation and the pack of 3", async ({ page }) => {
    await page.goto("/#planes");
    const plans = page.locator("#planes");
    const card = (name: string) => plans.locator("article").filter({ has: page.getByRole("heading", { name, exact: true }) });
    await expect(card("Mensual").getByText("7,90", { exact: true })).toBeVisible();
    await expect(card("Anual Bienestar").getByText("Equivale a 4,08 USD al mes")).toBeVisible();
    await expect(card("Anual Premium").getByText("99", { exact: true })).toBeVisible();
    await expect(card("Anual Premium").getByText("Equivale a 8,25 USD al mes")).toBeVisible();
    await expect(card("Anual Premium").getByText("El más completo")).toBeVisible();

    await expect(plans.getByRole("heading", { name: "Una meditación creada para ti, con cuencos de verdad" })).toBeVisible();
    await expect(card("1 meditación personalizada").getByText("25", { exact: true })).toBeVisible();
    const pack = card("Paquete de 3 meditaciones");
    await expect(pack.getByText("65", { exact: true })).toBeVisible();
    await expect(pack.getByText("Ahorras 10 USD")).toBeVisible();
    // Each button first goes to "Antes de continuar" (checkout.spec.ts), then to Hotmart; a one-off
    // product without a checkout yet says "Muy pronto".
    for (const [name, label, item] of [["Mensual", "Empezar mensual", "basic_monthly"], ["Anual Bienestar", "Quiero Bienestar", "basic_yearly"], ["Anual Premium", "Quiero el Premium", "premium_yearly"]] as const) {
      await expect(card(name).getByRole("link", { name: label })).toHaveAttribute("href", `/antes-de-pagar/${item}`);
    }
    for (const [name, label, item] of [["1 meditación personalizada", "Quiero mi meditación", "custom_meditation"], ["Paquete de 3 meditaciones", "Quiero el paquete", "custom_pack"]] as const) {
      const link = card(name).getByRole("link", { name: label });
      if (await link.count()) await expect(link).toHaveAttribute("href", `/antes-de-pagar/${item}`);
      else await expect(card(name).getByText("Muy pronto")).toBeVisible();
    }
    await expect(plans.locator("ol li")).toHaveCount(4);
  });

  test("structured data is valid JSON with the required types", async ({ page }) => {
    await page.goto("/");
    const raw = await page.locator('script[type="application/ld+json"]').textContent();
    const data = JSON.parse(raw ?? "{}");
    const types = data["@graph"].map((n: { "@type": string }) => n["@type"]);
    expect(types).toEqual(["Organization", "Person", "Product", ...(LANDING.faq ? ["FAQPage"] : [])]);
    const offers = data["@graph"][2].offers.map((o: { price: string }) => o.price);
    expect(offers).toEqual(["7.90", "49.00", "99.00"]);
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

  test("legal pages exist and, with their final texts, can be indexed", async ({ page }) => {
    for (const doc of ["terminos", "privacidad", "cookies", "salud", "garantia"]) {
      const res = await page.goto(`/legal/${doc}`);
      expect(res?.status()).toBe(200);
      await expect(page.locator('meta[name="robots"][content*="noindex"]')).toHaveCount(0);
    }
    expect((await page.goto("/legal/otra"))?.status()).toBe(404);
  });
});
