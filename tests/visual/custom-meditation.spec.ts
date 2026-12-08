/** Personalised meditation end to end: brief in Mi espacio → Hellen delivers → the buyer listens. */
import { expect, test } from "@playwright/test";
import { eq } from "drizzle-orm";
import * as schema from "../../db/schema.ts";
import { adminContext, createMember, lastEmailTo, signInContext, TEST_DB, testDb } from "./db.ts";

test.skip(!TEST_DB, "needs TEST_DATABASE_URL");

async function buyer() {
  const m = await createMember({ keys: [] }); // no plan: only the personalised meditation
  const [order] = await testDb()
    .insert(schema.orders)
    .values({ userId: m.id, serviceKey: "custom_meditation", status: "approved", hotmartTransaction: `HP-E2E-${m.id.slice(0, 8)}` })
    .returning({ id: schema.orders.id });
  return { ...m, orderId: order!.id };
}

test("the buyer tells Hellen, Hellen uploads the audio, the buyer listens", async ({ browser, baseURL }) => {
  const b = await buyer();
  const member = await browser.newContext();
  await signInContext(member, baseURL!, b.id);
  const page = await member.newPage();
  await page.goto("/miembros");
  await expect(page.getByText("Aquí tienes tu meditación personalizada")).toBeVisible();
  const section = page.locator("#personalizada");
  await expect(section.getByRole("heading", { name: "Cuéntale a Hellen qué quieres trabajar" })).toBeVisible();

  await section.getByLabel("¿Cómo te gustaría que Hellen te llame en la meditación?").fill("Anita");
  await section.getByLabel("¿Qué te gustaría trabajar?").fill("Mira esto en www.spam.com por favor");
  await section.getByRole("button", { name: "Enviar a Hellen" }).click();
  await expect(section.getByRole("alert")).toHaveText(/quita los enlaces/);

  await section.getByLabel("¿Qué te gustaría trabajar?").fill("Quiero soltar el miedo a empezar de nuevo en otro país.");
  await section.getByRole("button", { name: "Enviar a Hellen" }).click();
  await expect(section.getByText("Hellen ya recibió lo que le contaste")).toBeVisible();
  await page.reload();
  await expect(section.getByRole("heading", { name: "Hellen está creando tu meditación" })).toBeVisible();
  expect((await lastEmailTo("admin-e2e@prueba.test", /Nuevo pedido de meditación personalizada/)).text).toMatch(/\/admin\/personalizadas\//);

  const [row] = await testDb().select().from(schema.customMeditations).where(eq(schema.customMeditations.orderId, b.orderId));
  expect(row?.callName).toBe("Anita");

  // Hellen delivers from the panel.
  const admin = await browser.newContext();
  await adminContext(admin, baseURL!);
  const panel = await admin.newPage();
  await panel.goto(`/admin/personalizadas/${row!.id}`);
  await expect(panel.getByRole("heading", { name: "Meditación para Anita" })).toBeVisible();
  await expect(panel.getByText("Quiero soltar el miedo a empezar de nuevo en otro país.")).toBeVisible();
  await panel.getByLabel(/Archivo de audio/).setInputFiles("tests/fixtures/media/respiraciones/cierre.mp3");
  await panel.getByRole("button", { name: "Subir y entregar" }).click();
  await expect(panel.getByText("¡Entregada! Le enviamos un correo a la persona.")).toBeVisible();
  expect((await lastEmailTo(b.email, /está lista/)).text).toMatch(/\/miembros#personalizada/);
  await panel.goto("/admin/personalizadas");
  await expect(panel.getByRole("row", { name: new RegExp(b.email) })).toContainText("Entregada");

  // The buyer listens; nobody else can.
  await page.reload();
  await expect(section.getByRole("heading", { name: "Tu meditación, Anita" })).toBeVisible();
  const src = await section.locator("audio").getAttribute("src");
  expect((await page.request.get(src!)).status()).toBe(200);
  const stranger = await browser.newContext();
  const other = await createMember();
  await signInContext(stranger, baseURL!, other.id);
  expect((await stranger.request.get(new URL(src!, baseURL).toString())).status()).toBe(404);
  await Promise.all([member.close(), admin.close(), stranger.close()]);
});

test("crisis language: warm message with help lines at once, and a priority mark for Hellen", async ({ browser, baseURL }) => {
  const b = await buyer();
  const context = await browser.newContext();
  await signInContext(context, baseURL!, b.id);
  const page = await context.newPage();
  await page.goto("/miembros#personalizada");
  const section = page.locator("#personalizada");
  await section.getByLabel("¿Cómo te gustaría que Hellen te llame en la meditación?").fill("Luz");
  await section.getByLabel("¿Qué te gustaría trabajar?").fill("Últimamente no quiero seguir viviendo así, todo pesa demasiado.");
  await section.getByRole("button", { name: "Enviar a Hellen" }).click();
  const help = section.getByRole("alert");
  await expect(help.getByRole("heading", { name: "Gracias por confiar esto a Hellen" })).toBeVisible();
  await expect(help).toContainText("024");
  expect((await lastEmailTo("admin-e2e@prueba.test", /PRIORIDAD/)).subject).toMatch(/crisis/);
  await context.close();
});

test("Premium yearly: counter, one per month, private to the member", async ({ browser, baseURL }) => {
  const m = await createMember({ keys: ["catalog", "breathing", "sounds", "custom_meditation"] });
  await testDb()
    .insert(schema.subscriptions)
    .values({ userId: m.id, planKey: "premium_yearly", tier: "premium", period: "yearly", status: "active", hotmartSubscriberCode: `E2E-${m.id}` });
  const context = await browser.newContext();
  await signInContext(context, baseURL!, m.id);
  const page = await context.newPage();
  await page.goto("/miembros#personalizada");
  const section = page.locator("#personalizada");
  await expect(section.getByRole("heading", { name: "Pide tu meditación de este mes" })).toBeVisible();
  await expect(section.getByText("Te quedan 12 de 12 este año · una por mes.")).toBeVisible();
  await expect(page.getByText("Tu plan incluye una meditación creada para ti cada mes.")).toBeVisible();

  await section.getByLabel("¿Cómo te gustaría que Hellen te llame en la meditación?").fill("Sol");
  await section.getByLabel("¿Qué te gustaría trabajar?").fill("Quiero recuperar la calma antes de dormir.");
  await section.getByRole("button", { name: "Enviar a Hellen" }).click();
  await expect(section.getByText("Hellen ya recibió lo que le contaste")).toBeVisible();
  await page.reload();
  await expect(section.getByText("Te quedan 11 de 12 este año · una por mes.")).toBeVisible();
  await expect(section.getByText(/Ya pediste la de este mes\. La próxima se abre el/)).toBeVisible();
  await expect(section.getByRole("heading", { name: "Hellen está creando tu meditación" })).toBeVisible();
  await expect(section.getByText(/Incluida en Premium · pedida el/)).toBeVisible();
  await expect(section.getByLabel("¿Qué te gustaría trabajar?")).toHaveCount(0);

  const admin = await browser.newContext();
  await adminContext(admin, baseURL!);
  const panel = await admin.newPage();
  await panel.goto("/admin/personalizadas");
  await expect(panel.getByRole("row", { name: new RegExp(m.email) })).toContainText("Premium");
  await Promise.all([context.close(), admin.close()]);
});
