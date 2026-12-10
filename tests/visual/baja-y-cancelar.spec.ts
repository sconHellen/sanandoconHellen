/** Unsubscribing from optional emails and "Cancelar mi plan" (2026-12-10). */
import { randomBytes } from "node:crypto";
import { expect, test } from "@playwright/test";
import { eq } from "drizzle-orm";
import { createMember, signInContext, TEST_DB, testDb } from "./db.ts";
import * as schema from "../../db/schema.ts";

test.skip(!TEST_DB, "needs TEST_DATABASE_URL");

test("unsubscribe link: confirm with a button, undo, and the one-click URL", async ({ page, request }) => {
  const token = randomBytes(32).toString("base64url");
  const email = `baja-${Date.now()}@prueba.test`;
  await testDb().insert(schema.emailPreferences).values({ email, token });
  const off = async () => (await testDb().select().from(schema.emailPreferences).where(eq(schema.emailPreferences.token, token)))[0]?.customMonthOffAt;

  await page.goto(`/baja/${token}?tipo=custom_month`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("¿Dejar de recibir estos correos?");
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
  expect(await off(), "opening the page changes nothing").toBeFalsy();
  await page.getByRole("button", { name: "Sí, darme de baja" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Listo, ya no te escribiremos");
  await expect(page.getByText(email)).toBeVisible();
  expect(await off()).toBeTruthy();
  await page.getByRole("button", { name: /volver a recibirlos/ }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("¿Dejar de recibir estos correos?");
  expect(await off()).toBeFalsy();

  const res = await request.post(`/api/baja/${token}?tipo=custom_month`, { form: { "List-Unsubscribe": "One-Click" } });
  expect(res.status()).toBe(200);
  expect(await off()).toBeTruthy();
  expect((await request.post(`/api/baja/${"x".repeat(43)}?tipo=custom_month`)).status(), "unknown tokens reveal nothing").toBe(200);

  await page.goto(`/baja/${"y".repeat(43)}?tipo=custom_month`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Este enlace ya no es válido");
});

test("Cancelar mi plan: confirmation first; if Hotmart cannot do it, the steps to cancel there", async ({ browser, baseURL }) => {
  const ctx = await browser.newContext();
  const m = await createMember();
  await testDb()
    .insert(schema.subscriptions)
    .values({ userId: m.id, planKey: "basic_monthly", tier: "basic", period: "monthly", status: "active", hotmartSubscriberCode: `C-${m.id}`, currentPeriodEnd: new Date("2027-01-15T10:00:00Z") });
  await signInContext(ctx, baseURL!, m.id);
  const page = await ctx.newPage();
  await page.goto("/miembros#mi-plan");
  const plan = page.locator("#mi-plan");
  await plan.getByRole("button", { name: "Cancelar mi plan" }).click();
  const dialog = page.getByRole("dialog", { name: /¿Cancelar tu plan/ });
  await expect(dialog).toContainText("Conservas el acceso hasta el 15 de enero de 2027");
  await expect(dialog.getByRole("button", { name: "Mantener mi plan" })).toBeFocused();
  await dialog.getByRole("button", { name: "Mantener mi plan" }).click();
  await expect(dialog).toBeHidden();

  // The test server has no Hotmart credentials: the person gets the way to do it in Hotmart.
  await plan.getByRole("button", { name: "Cancelar mi plan" }).click();
  await dialog.getByRole("button", { name: "Sí, cancelar mi plan" }).click();
  await expect(dialog.getByRole("alert")).toContainText("No pudimos cancelarlo desde aquí");
  await expect(dialog.getByRole("link", { name: "consumer.hotmart.com" })).toHaveAttribute("href", "https://consumer.hotmart.com");
  const [sub] = await testDb().select().from(schema.subscriptions).where(eq(schema.subscriptions.userId, m.id));
  expect(sub?.status).toBe("active");
  await ctx.close();
});
