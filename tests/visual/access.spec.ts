/**
 * Brief §8 end to end in a real browser: link by email → confirmation button → terms →
 * members area; device change; "No fui yo"; sign out; one playback at a time.
 * Needs TEST_DATABASE_URL; emails are read from the server's outbox folder.
 */
import { expect, test, type Page } from "@playwright/test";
import { asNewVisitor } from "./helpers.ts";
import { createMember, lastEmailTo, linkIn, signInContext, TEST_DB } from "./db.ts";

test.skip(!TEST_DB, "needs TEST_DATABASE_URL");

async function requestLink(page: Page, email: string) {
  await page.goto("/acceso/entrar");
  await page.getByLabel("Tu correo de compra").fill(email);
  await page.getByRole("button", { name: "Enviarme el enlace" }).click();
  await expect(page.getByRole("status")).toContainText("te enviamos un enlace");
  return linkIn((await lastEmailTo(email, /enlace|acceso/i)).text, "/acceso/confirmar?token=");
}

test("members area redirects visitors to sign in", async ({ page }) => {
  await page.goto("/miembros/meditaciones");
  await expect(page).toHaveURL(/\/acceso\/entrar$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Entrar");
});

test("thank-you page after paying points to the email and to a new link", async ({ page }) => {
  await page.goto("/acceso/gracias");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("¡Gracias por darte este espacio!");
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
  await page.getByRole("link", { name: "¿No te llegó? Pídelo aquí" }).click();
  await expect(page).toHaveURL(/\/acceso\/entrar$/);
});

test("unknown emails get the same answer and no email", async ({ page, context }) => {
  await asNewVisitor(context);
  await page.goto("/acceso/entrar");
  await page.getByLabel("Tu correo de compra").fill("nadie@prueba.test");
  await page.getByRole("button", { name: "Enviarme el enlace" }).click();
  await expect(page.getByRole("status")).toContainText("Si ese correo tiene una suscripción activa");
  await expect(lastEmailTo("nadie@prueba.test", undefined, 1500)).rejects.toThrow();
});

test("link → confirm button → terms (unticked) → members; the link works once", async ({ page, context }) => {
  await asNewVisitor(context);
  const m = await createMember();
  const link = await requestLink(page, m.email);

  // Opening the link does not use it (mail scanners); only the button does.
  await page.goto(link);
  await page.goto(link);
  await page.getByRole("button", { name: "Entrar desde este dispositivo" }).click();

  await expect(page).toHaveURL(/\/acceso\/terminos$/);
  const boxes = page.getByRole("checkbox");
  await expect(boxes).toHaveCount(3);
  for (const b of await boxes.all()) await expect(b).not.toBeChecked();
  for (const b of await boxes.all()) await b.check();
  await page.getByRole("button", { name: "Aceptar y continuar" }).click();
  await expect(page).toHaveURL(/\/miembros$/);
  await expect(page.getByRole("button", { name: "Salir" })).toBeVisible();

  // Second use of the same link.
  await page.goto(link);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Este enlace ya no sirve");
});

test("cookies are httpOnly, Secure and SameSite=Lax", async ({ page, context, baseURL }) => {
  const m = await createMember();
  await signInContext(context, baseURL!, m.id);
  await page.goto("/miembros");
  const session = (await context.cookies()).find((c) => c.name === "__Host-sch_session");
  expect(session?.httpOnly).toBe(true);
  expect(session?.secure).toBe(true);
  expect(session?.sameSite).toBe("Lax");
});

test("another device: both stay signed in, the owner is warned and can revoke the new one", async ({ browser, baseURL }) => {
  const m = await createMember();
  const oldDevice = await browser.newContext();
  await signInContext(oldDevice, baseURL!, m.id);
  const oldPage = await oldDevice.newPage();
  await oldPage.goto("/miembros");
  await expect(oldPage).toHaveURL(/\/miembros$/);

  const newDevice = await browser.newContext();
  await asNewVisitor(newDevice);
  const newPage = await newDevice.newPage();
  await newPage.goto(await requestLink(newPage, m.email));
  await newPage.getByRole("button", { name: "Entrar desde este dispositivo" }).click();
  await expect(newPage).toHaveURL(/\/miembros$/); // terms already accepted for this account

  // Any device, any time (2026-12-10): the previous device keeps working.
  await oldPage.reload();
  await expect(oldPage).toHaveURL(/\/miembros$/);

  // Warning email with "No fui yo".
  const notice = await lastEmailTo(m.email, /nuevo dispositivo/);
  await oldPage.goto(linkIn(notice.text, "/acceso/no-fui-yo?token="));
  await oldPage.getByRole("button", { name: "Desconectar ese dispositivo" }).click();
  await expect(oldPage.getByRole("status")).toContainText("desconectamos ese dispositivo");
  await newPage.reload();
  await expect(newPage).toHaveURL(/\/acceso\/entrar$/);
  await oldPage.goto("/miembros");
  await expect(oldPage).toHaveURL(/\/miembros$/);
  await oldDevice.close();
  await newDevice.close();
});

test("sign out closes the session on this device", async ({ page, context, baseURL }) => {
  const m = await createMember();
  await signInContext(context, baseURL!, m.id);
  await page.goto("/miembros");
  await page.getByRole("button", { name: "Salir" }).click();
  await expect(page).toHaveURL(/\/acceso\/entrar\?salida=1$/);
  await page.goto("/miembros");
  await expect(page).toHaveURL(/\/acceso\/entrar$/);
});

test("paid audio needs a member with a plan; members without a plan see a notice", async ({ browser, baseURL }) => {
  const asset = "/api/media/respiraciones/fondo/seda";
  const visitor = await browser.newContext();
  expect((await visitor.request.get(asset, { maxRedirects: 0 })).status()).toBe(403);

  const member = await browser.newContext();
  await signInContext(member, baseURL!, (await createMember()).id);
  expect((await member.request.get(asset, { maxRedirects: 0 })).status()).toBe(200);

  const expired = await browser.newContext();
  await signInContext(expired, baseURL!, (await createMember({ keys: [] })).id);
  expect((await expired.request.get(asset, { maxRedirects: 0 })).status()).toBe(403);
  const page = await expired.newPage();
  await page.goto("/miembros");
  await expect(page.getByText("Tu plan no está activo")).toBeVisible();
  await Promise.all([visitor.close(), member.close(), expired.close()]);
});

test("one playback per account: a newer player makes the older one stop", async ({ browser, baseURL }) => {
  const ctx = await browser.newContext();
  await signInContext(ctx, baseURL!, (await createMember()).id);
  const page = await ctx.newPage();
  await page.goto("/miembros");
  const call = (action: string, playbackId: string) =>
    page.evaluate(
      async ([a, p]) => (await (await fetch("/api/playback", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: a, playbackId: p }) })).json()) as { status: string },
      [action, playbackId],
    );
  expect((await call("start", "reproductorA1")).status).toBe("ok");
  expect((await call("heartbeat", "reproductorA1")).status).toBe("ok");
  expect((await call("start", "reproductorB2")).status).toBe("ok");
  expect((await call("heartbeat", "reproductorA1")).status).toBe("stop");
  expect((await call("heartbeat", "reproductorB2")).status).toBe("ok");
  // Cross-site posts are refused.
  const res = await ctx.request.post("/api/playback", { headers: { Origin: "https://otro.example" }, data: { action: "start", playbackId: "reproductorC3" } });
  expect(res.status()).toBe(403);
  await ctx.close();
});
