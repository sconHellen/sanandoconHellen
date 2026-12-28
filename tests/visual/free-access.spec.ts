/** Admin › Gratis: Hellen and Keyron choose which meditations are free (owners, 2026-12-28). */
import { expect, test } from "@playwright/test";
import { eq } from "drizzle-orm";
import * as schema from "../../db/schema.ts";
import { adminContext, TEST_DB, testDb } from "./db.ts";

test.skip(!TEST_DB, "needs TEST_DATABASE_URL");
test.describe.configure({ mode: "serial" });

test.afterAll(async () => {
  await testDb().delete(schema.catalogSettings).where(eq(schema.catalogSettings.id, 1));
});

test("the panel opens a meditation to everyone and takes it back; the landing's one must stay free", async ({ browser, baseURL, request }) => {
  expect((await request.get("/api/escenas/dormir")).status()).toBe(403);
  const admin = await browser.newContext();
  await adminContext(admin, baseURL!);
  const panel = await admin.newPage();
  await panel.goto("/admin/gratis");
  await expect(panel.getByRole("heading", { level: 1 })).toHaveText("Meditaciones gratis");
  // Space by space, as on the site; by default only «Amor propio», also on the landing.
  await expect(panel.getByRole("group", { name: "Dormir mejor" })).toBeVisible();
  const amor = panel.locator('[data-meditation="amor"]');
  await expect(amor.getByRole("checkbox")).toBeChecked();
  await expect(amor.getByRole("radio", { name: /^En la portada/ })).toBeChecked();
  await expect(panel.locator('[data-meditation="proposito"]').getByRole("checkbox")).not.toBeChecked();

  // Open «Dormir en paz» to everyone.
  const dormir = panel.locator('[data-meditation="dormir"]');
  await expect(dormir.getByRole("radio")).toBeDisabled();
  await dormir.getByRole("checkbox").check();
  await panel.getByRole("button", { name: "Guardar cambios" }).click();
  await expect(panel.getByRole("status")).toHaveText(/Guardado: 2 meditaciones gratis/);
  expect((await request.get("/api/escenas/dormir")).status()).toBe(200);
  expect((await request.get("/api/media/meditaciones/voz/dormir")).status()).toBe(200);
  const visitor = await browser.newPage();
  await visitor.goto("/espacios/dormir-mejor");
  await expect(visitor.getByRole("region", { name: "Noches", exact: true }).getByText("Gratis", { exact: true })).toHaveCount(1);
  await visitor.goto("/");
  await expect(visitor.locator("#que-necesitas").getByText("Gratis", { exact: true })).toHaveCount(2);

  // Nothing free is refused: the landing needs one.
  await panel.reload();
  await panel.locator('[data-meditation="amor"]').getByRole("checkbox").uncheck();
  await panel.locator('[data-meditation="dormir"]').getByRole("checkbox").uncheck();
  await panel.getByRole("button", { name: "Guardar cambios" }).click();
  await expect(panel.getByRole("status")).toHaveText("Deja al menos una meditación gratis: la portada la usa como prueba.");

  // Back to the default, and the change is in the activity log.
  await panel.reload();
  await panel.locator('[data-meditation="dormir"]').getByRole("checkbox").uncheck();
  await panel.getByRole("button", { name: "Guardar cambios" }).click();
  await expect(panel.getByRole("status")).toHaveText(/Guardado: 1 meditación gratis/);
  expect((await request.get("/api/escenas/dormir")).status()).toBe(403);
  const [row] = await testDb().select().from(schema.catalogSettings);
  expect(row).toMatchObject({ freeMeditations: ["amor"], trialMeditation: "amor" });
  const logs = await testDb().select().from(schema.auditLog).where(eq(schema.auditLog.action, "admin_free_access_changed"));
  expect(logs.length).toBeGreaterThanOrEqual(2);
  await Promise.all([admin.close(), visitor.close()]);
});

test("only the admins reach the page", async ({ page, request }) => {
  await page.goto("/admin/gratis");
  await expect(page).toHaveURL(/\/admin\/entrar/);
  expect((await request.get("/admin/gratis", { maxRedirects: 0 })).status()).toBeGreaterThanOrEqual(300);
});
