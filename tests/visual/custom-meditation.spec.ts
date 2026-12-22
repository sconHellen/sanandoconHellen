/** Personalised meditation end to end: brief in Mi espacio → Hellen delivers → the buyer listens. */
import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { eq } from "drizzle-orm";
import * as schema from "../../db/schema.ts";
import { adminContext, createMember, lastEmailTo, signInContext, TEST_DB, testDb } from "./db.ts";
import { makeZip } from "../fixtures/zip-writer.ts";

test.skip(!TEST_DB, "needs TEST_DATABASE_URL");

async function buyer(serviceKey: "custom_meditation" | "custom_pack" = "custom_meditation") {
  const m = await createMember({ keys: [] }); // no plan: only the personalised meditation
  const [order] = await testDb()
    .insert(schema.orders)
    .values({ userId: m.id, serviceKey, status: "approved", hotmartTransaction: `HP-E2E-${m.id.slice(0, 8)}` })
    .returning({ id: schema.orders.id });
  return { ...m, orderId: order!.id };
}

/** Hellen's form: answers every required question (the name and "what is happening" given). */
async function fillForm(page: Page, name: string, life: string) {
  await page.getByLabel("¿Cómo quieres que te llame?").fill(name);
  const pick = (q: string, ...options: string[]) => Promise.all(options.map((o) => page.getByRole("group", { name: q }).getByText(o, { exact: true }).click()));
  await pick("¿Cómo prefieres que te hable?", "En femenino");
  await page.getByLabel("¿Desde qué país me escuchas?").fill("Costa Rica");
  await pick("¿Para qué quieres esta meditación?", "Amor propio");
  await page.getByLabel("¿Qué está pasando en tu vida ahora?").fill(life);
  await pick("¿Cómo te sientes hoy?", "Miedo");
  await pick("¿Cómo te sientes hoy?", "Cansancio");
  await pick("¿Cómo te gustaría sentirte al terminar?", "Con fuerza");
  await pick("Duración", "Unos 10 min");
  await pick("¿Cuándo la vas a escuchar?", "Antes de dormir");
  await pick("¿Has meditado antes?", "A veces");
  await pick("¿Dónde te sientes en paz?", "Playa");
  await pick("En lo espiritual, prefieres…", "Dios");
  await pick("¿Tienes asma, embarazo o alguna condición del corazón?", "No");
  await page.getByLabel(/no sustituye un tratamiento/).check();
  await page.getByLabel(/Doy mi permiso/).check();
}

const send = (page: Page) => page.getByRole("button", { name: "Crear mi meditación ✦" }).click();

test("the buyer tells Hellen, Hellen uploads the audio, the buyer listens", async ({ browser, baseURL }) => {
  const b = await buyer();
  const member = await browser.newContext();
  await signInContext(member, baseURL!, b.id);
  const page = await member.newPage();
  await page.goto("/miembros");
  // Only the personalised meditation: no locked catalog, breathing or sounds; a small invitation instead.
  await expect(page.getByText("Aquí está tu meditación personalizada")).toBeVisible();
  await expect(page.locator("#meditaciones")).toHaveCount(0);
  await expect(page.locator("#sonidos")).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Conoce los planes" })).toHaveAttribute("href", "/#planes");
  // What a plan opens: every space and the breathing space, all behind a padlock, leading to the plans.
  const plans = page.locator("#mi-plan");
  await expect(plans.getByRole("heading", { name: "Dormir mejor" })).toBeVisible();
  await expect(plans.getByRole("heading", { name: "Manifestar mis sueños" })).toBeVisible();
  await expect(plans.getByText("Gratis")).toHaveCount(0);
  await expect(plans.getByText("Con un plan →")).toHaveCount(7);
  for (const href of await plans.locator("a").evaluateAll((as) => as.map((a) => a.getAttribute("href")))) expect(href).toBe("/#planes");
  // One still to ask for: the count, and no buying another one yet (not even by the address).
  await expect(page.locator("[data-balance]")).toHaveText("Te queda 1 meditación personalizada por pedir.");
  await expect(page.getByRole("link", { name: "1 meditación · 25 USD" })).toHaveCount(0);
  await expect(page.getByText(/Todavía tienes 1 meditación por pedir/)).toBeVisible();
  await page.goto("/antes-de-pagar/custom_pack");
  for (const box of await page.getByRole("checkbox").all()) await box.check();
  await page.getByRole("button", { name: /^Continuar al pago/ }).click();
  await expect(page.locator("form").getByRole("alert")).toContainText("Todavía tienes 1 meditación por pedir");
  await page.goto("/miembros");
  const section = page.locator("#personalizada");
  await expect(section.getByRole("heading", { name: "Cuéntale a Hellen qué quieres trabajar" })).toBeVisible();

  await section.getByRole("link", { name: "Completar el formulario" }).click();
  await expect(page).toHaveURL(new RegExp(`/miembros/personalizada/${b.orderId}$`));
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Una meditación creada solo para ti");

  // A missing answer: the message names it, and nothing written is lost.
  await page.getByLabel("¿Cómo quieres que te llame?").fill("Anita");
  await send(page);
  await expect(page.locator("main").getByRole("alert")).toContainText("Elige cómo prefieres que te hable");
  await expect(page.getByLabel("¿Cómo quieres que te llame?")).toHaveValue("Anita");

  await fillForm(page, "Anita", "Mira esto en www.spam.com por favor");
  await send(page);
  await expect(page.locator("main").getByRole("alert")).toHaveText(/quita los enlaces/);

  await page.getByLabel("¿Qué está pasando en tu vida ahora?").fill("Quiero soltar el miedo a empezar de nuevo en otro país.");
  await send(page);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Tu meditación ya está en camino");
  await expect(page.getByText(/en los próximos 8 días/)).toBeVisible();
  await page.getByRole("link", { name: "Volver a mis espacios" }).click();
  await expect(page).toHaveURL(/\/miembros$/);
  // All asked for: no count, and now another one can be bought.
  await expect(page.locator("[data-balance]")).toHaveCount(0);
  await expect(page.getByRole("link", { name: "1 meditación · 25 USD" })).toBeVisible();
  await page.getByRole("link", { name: "Paquete de 3 · 65 USD" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  // Already sent: the form's address goes back to Mi espacio.
  await page.goto(`/miembros/personalizada/${b.orderId}`);
  await expect(page).toHaveURL(/\/miembros#personalizada$/);
  await expect(section.getByRole("heading", { name: "Hellen está creando tu meditación" })).toBeVisible();
  // The form as sent, read-only, in Mi espacio.
  await section.getByText("Ver tu formulario").click();
  // Same design as the form, locked: chosen chips ticked, nothing editable.
  await expect(section.getByText("Formulario enviado · solo lectura")).toBeVisible();
  await expect(section.getByRole("heading", { name: "Sobre ti" })).toBeVisible();
  await expect(section.getByText("Quiero soltar el miedo a empezar de nuevo en otro país.")).toBeVisible();
  const feel = section.getByRole("group", { name: "¿Cómo te sientes hoy?" });
  await expect(feel.getByRole("checkbox", { name: "Cansancio" })).toBeChecked();
  await expect(feel.getByRole("checkbox", { name: "Miedo" })).toBeChecked();
  await expect(feel.getByRole("checkbox", { name: "Ansiedad" })).not.toBeChecked();
  await expect(feel.getByRole("checkbox", { name: "Ansiedad" })).toBeDisabled();
  const notice = await lastEmailTo("admin-e2e@prueba.test", /Nuevo pedido de meditación personalizada: Anita/);
  expect(notice.text).toMatch(/\/admin\/personalizadas\//);
  // The form itself, drawn in the email body.
  expect(notice.html).toContain("Formulario enviado · solo lectura");
  expect(notice.html).toContain("✓ Cansancio");
  // The sales inbox gets it too, with the form as a PDF.
  const sales = (await lastEmailTo("ventas-e2e@prueba.test", /Nuevo pedido de meditación personalizada: Anita/)) as unknown as { text: string; attachments: { filename: string; path: string }[] };
  expect(sales.text).toMatch(/\/admin\n|\/admin$/m);
  expect(sales.attachments).toHaveLength(1);
  expect(sales.attachments[0]!.filename).toMatch(/^formulario-anita-\d{4}-\d{2}-\d{2}\.pdf$/);
  const pdf = readFileSync(sales.attachments[0]!.path).toString("latin1");
  expect(pdf.startsWith("%PDF")).toBe(true);
  expect(pdf).toContain("Quiero soltar el miedo a empezar de nuevo en otro pa\u00eds.");

  const [row] = await testDb().select().from(schema.customMeditations).where(eq(schema.customMeditations.orderId, b.orderId));
  expect(row?.callName).toBe("Anita");
  expect(row?.answers).toMatchObject({ pais: "Costa Rica", hoy: ["Cansancio", "Miedo"], proposito: ["Amor propio"] });

  // Hellen delivers from the panel.
  const admin = await browser.newContext();
  await adminContext(admin, baseURL!);
  const panel = await admin.newPage();
  await panel.goto(`/admin/personalizadas/${row!.id}`);
  await expect(panel.getByRole("heading", { name: "Meditación para Anita" })).toBeVisible();
  await expect(panel.getByText("Quiero soltar el miedo a empezar de nuevo en otro país.")).toBeVisible();
  await expect(panel.getByRole("group", { name: "¿Cómo te sientes hoy?" }).getByRole("checkbox", { name: "Miedo" })).toBeChecked();
  await panel.getByLabel("Paquete de la meditación (.zip), el video (MP4) o solo el audio").setInputFiles("tests/fixtures/media/respiraciones/cierre.mp3");
  await panel.getByRole("button", { name: "Subir y entregar" }).click();
  await expect(panel.getByText("¡Entregada! Le enviamos un correo a la persona.")).toBeVisible();
  expect((await lastEmailTo(b.email, /está lista/)).text).toMatch(/\/miembros#personalizada/);
  await panel.goto("/admin/personalizadas");
  await expect(panel.getByRole("row", { name: new RegExp(b.email) })).toContainText("Entregada");

  // The buyer listens; nobody else can.
  await page.reload();
  await expect(section.getByRole("heading", { name: "Tu meditación, Anita" })).toBeVisible();
  await section.getByText("Ver tu formulario").click();
  await expect(section.getByText("Costa Rica")).toBeVisible();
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
  await page.goto(`/miembros/personalizada/${b.orderId}`);
  await fillForm(page, "Luz", "Últimamente no quiero seguir viviendo así, todo pesa demasiado.");
  await send(page);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Tu meditación ya está en camino");
  const help = page.locator("main").getByRole("alert");
  await expect(help.getByRole("heading", { name: "Gracias por confiar esto a Hellen" })).toBeVisible();
  await expect(help).toContainText("024");
  expect((await lastEmailTo("admin-e2e@prueba.test", /PRIORIDAD/)).subject).toMatch(/crisis/);
  await context.close();
});

test("Premium yearly: counter, 15 days between requests, private to the member", async ({ browser, baseURL }) => {
  const m = await createMember({ keys: ["catalog", "breathing", "sounds", "custom_meditation"] });
  await testDb()
    .insert(schema.subscriptions)
    .values({ userId: m.id, planKey: "premium_yearly", tier: "premium", period: "yearly", status: "active", hotmartSubscriberCode: `E2E-${m.id}` });
  const context = await browser.newContext();
  await signInContext(context, baseURL!, m.id);
  const page = await context.newPage();
  await page.goto("/miembros#personalizada");
  const section = page.locator("#personalizada");
  await expect(section.getByRole("heading", { name: "Dispones de 3 meditaciones personalizadas" })).toBeVisible();
  await expect(section.getByText(/Te quedan 3 de 3 este año, con un formulario para cada una\. Puedes pedir una cada 15 días/)).toBeVisible();
  await expect(section.getByText(/Gracias por regalarte este momento/)).toBeVisible();
  await expect(page.locator("[data-balance]")).toHaveText("Te quedan 3 meditaciones personalizadas por pedir.");
  const includes = page.locator("[data-plan-includes]");
  await expect(includes).toContainText("Todas las meditaciones");
  await expect(includes).toContainText("22 respiraciones conscientes");
  await expect(includes).toContainText("3 meditaciones personalizadas disponibles");

  await section.getByRole("link", { name: "Completar el formulario" }).click();
  await expect(page).toHaveURL(/\/miembros\/personalizada\/premium$/);
  await fillForm(page, "Sol", "Quiero recuperar la calma antes de dormir.");
  await send(page);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Tu meditación ya está en camino");
  await page.goto("/miembros#personalizada");
  await expect(section.getByText(/Te quedan 2 de 3 este año/)).toBeVisible();
  // Two left (waiting the 15 days still counts): no buying more yet.
  await expect(page.locator("[data-balance]")).toHaveText("Te quedan 2 meditaciones personalizadas por pedir.");
  await expect(page.getByRole("link", { name: "1 meditación · 25 USD" })).toHaveCount(0);
  await expect(section.getByText(/Podrás pedir la siguiente el/)).toBeVisible();
  await expect(section.getByRole("heading", { name: "Hellen está creando tu meditación" })).toBeVisible();
  await expect(section.getByText(/Incluida en Premium · pedida el/)).toBeVisible();
  await expect(section.getByRole("link", { name: "Completar el formulario" })).toHaveCount(0);
  // The same locked form as any other purchase: in Mi espacio, in the email and in the panel.
  await section.getByText("Ver tu formulario").click();
  await expect(section.getByText("Formulario enviado · solo lectura")).toBeVisible();
  await expect(section.getByText("Quiero recuperar la calma antes de dormir.")).toBeVisible();
  expect((await lastEmailTo("admin-e2e@prueba.test", /personalizada: Sol$/)).html).toContain("Quiero recuperar la calma antes de dormir.");

  const admin = await browser.newContext();
  await adminContext(admin, baseURL!);
  const panel = await admin.newPage();
  await panel.goto("/admin/personalizadas");
  await expect(panel.getByRole("row", { name: new RegExp(m.email) })).toContainText("Plan comprado");
  const [brief] = await testDb().select().from(schema.customMeditations).where(eq(schema.customMeditations.userId, m.id));
  await panel.goto(`/admin/personalizadas/${brief!.id}`);
  await expect(panel.locator("[data-origin]")).toHaveText("Comprada con su plan · Premium anual");
  await expect(panel.locator("[data-access-state]")).toHaveText("Activa");
  await expect(panel.locator("[data-person-count=delivered] strong")).toHaveText("0");
  await expect(panel.locator("[data-person-count=to-create] strong")).toHaveText("1");
  await expect(panel.locator("[data-person-count=to-ask] strong")).toHaveText("2");
  await expect(panel.getByText("solo lectura")).toBeVisible();
  await expect(panel.getByText("Quiero recuperar la calma antes de dormir.")).toBeVisible();
  await Promise.all([context.close(), admin.close()]);
});

test("pack of 3: one form per meditation, with what is left", async ({ browser, baseURL }) => {
  const b = await buyer("custom_pack");
  const member = await browser.newContext();
  await signInContext(member, baseURL!, b.id);
  const page = await member.newPage();
  await page.goto("/miembros");
  const section = page.locator("#personalizada");
  await expect(section.getByRole("heading", { name: "Pide tu próxima meditación del paquete" })).toBeVisible();
  await expect(section.getByText(/Paquete de 3 · te quedan 3 · puedes pedirlas hasta el/)).toBeVisible();
  await expect(page.locator("[data-balance]")).toHaveText("Te quedan 3 meditaciones personalizadas por pedir.");

  await section.getByRole("link", { name: "Completar el formulario" }).click();
  await fillForm(page, "Sol", "Quiero acompañar mi proceso de cambio de trabajo con calma.");
  await send(page);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Tu meditación ya está en camino");

  await page.goto("/miembros");
  await expect(section.getByText(/Paquete de 3 · te quedan 2/)).toBeVisible();
  await expect(section.getByRole("heading", { name: "Hellen está creando tu meditación" })).toHaveCount(1);

  // The second one of the pack: its own form, its own answers, shown apart from the first.
  await section.getByRole("link", { name: "Completar el formulario" }).click();
  await fillForm(page, "Luna", "Quiero soltar el enojo con mi hermana.");
  await send(page);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Tu meditación ya está en camino");
  await page.goto("/miembros");
  await expect(section.getByText(/Paquete de 3 · te queda 1 ·/)).toBeVisible();
  await expect(page.locator("[data-balance]")).toHaveText("Te queda 1 meditación personalizada por pedir.");
  await expect(page.getByRole("link", { name: "Paquete de 3 · 65 USD" })).toHaveCount(0);
  const cards = section.locator("article").filter({ has: page.getByText("Ver tu formulario") });
  await expect(cards).toHaveCount(2);
  const lives = { Sol: "Quiero acompañar mi proceso de cambio de trabajo con calma.", Luna: "Quiero soltar el enojo con mi hermana." };
  for (const i of [0, 1]) {
    const card = cards.nth(i);
    await card.getByText("Ver tu formulario").click();
    await expect(card.getByText("Formulario enviado · solo lectura")).toBeVisible();
  }
  for (const [name, life] of Object.entries(lives)) {
    // Each life text sits in exactly one card, and each email to the team carries its own form.
    await expect(cards.filter({ hasText: life })).toHaveCount(1);
    const html = (await lastEmailTo("admin-e2e@prueba.test", new RegExp(`personalizada: ${name}$`))).html;
    expect(html).toContain(life);
    expect(html).not.toContain(Object.values(lives).find((l) => l !== life)!);
  }
  await expect(section.getByText("Quiero acompañar mi proceso de cambio de trabajo con calma.")).toHaveCount(1);
  await expect(section.getByText("Quiero soltar el enojo con mi hermana.")).toHaveCount(1);

  // And each order page in the panel shows only its own form.
  const rows = await testDb().select().from(schema.customMeditations).where(eq(schema.customMeditations.userId, b.id));
  expect(rows).toHaveLength(2);
  const admin = await browser.newContext();
  await adminContext(admin, baseURL!);
  const panel = await admin.newPage();
  for (const r of rows) {
    await panel.goto(`/admin/personalizadas/${r.id}`);
    await expect(panel.getByText("solo lectura")).toBeVisible();
    await expect(panel.getByText((r.answers as Record<string, string>).vida!)).toBeVisible();
    const other = rows.find((x) => x.id !== r.id)!.answers as Record<string, string>;
    await expect(panel.getByText(other.vida!)).toHaveCount(0);
  }
  await Promise.all([member.close(), admin.close()]);
});

test("Hellen delivers her package (.zip): the buyer hears it with its scene, like the catalog", async ({ browser, baseURL }) => {
  const b = await buyer();
  const member = await browser.newContext();
  await signInContext(member, baseURL!, b.id);
  const page = await member.newPage();
  await page.goto(`/miembros/personalizada/${b.orderId}`);
  await fillForm(page, "Lucía", "Quiero sentirme acompañada por algo más grande.");
  await send(page);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Tu meditación ya está en camino");
  const [row] = await testDb().select().from(schema.customMeditations).where(eq(schema.customMeditations.orderId, b.orderId));

  // The same package as the catalog's: a folder with index.html (voice named with a version), voice and music.
  const html = readFileSync("design/meditaciones/Espacio divino/meditaciones/Conectar con lo divino.html", "utf8").replace('src="voz.mp4"', 'src="voz-v2.mp4"');
  const zip = makeZip(
    {
      "Para Lucía/index.html": html,
      "Para Lucía/voz-v2.mp4": readFileSync("tests/fixtures/media/meditaciones/espacio-divino/divino/voz.mp4"),
      "Para Lucía/musica.mp4": readFileSync("tests/fixtures/media/meditaciones/espacio-divino/divino/musica.mp4"),
    },
    { deflate: true },
  );
  const admin = await browser.newContext();
  await adminContext(admin, baseURL!);
  const panel = await admin.newPage();
  await panel.goto(`/admin/personalizadas/${row!.id}`);
  // A broken package is explained and nothing is delivered.
  await panel.getByLabel("Paquete de la meditación (.zip), el video (MP4) o solo el audio").setInputFiles({ name: "mal.zip", mimeType: "application/zip", buffer: makeZip({ "index.html": html }) });
  await panel.getByRole("button", { name: "Subir y entregar" }).click();
  await expect(panel.getByRole("status")).toHaveText("El .zip no tiene la voz (voz.mp4).");
  await panel.getByLabel("Paquete de la meditación (.zip), el video (MP4) o solo el audio").setInputFiles({ name: "Para Lucía.zip", mimeType: "application/zip", buffer: zip });
  await panel.getByRole("button", { name: "Subir y entregar" }).click();
  await expect(panel.getByText("¡Entregada! Le enviamos un correo a la persona.")).toBeVisible();
  await expect(panel.getByText("Entregada con su escena")).toBeVisible();
  await expect(panel.getByText(/«Conectar con lo divino» · 14 min · 11 capítulos · con su música/)).toBeVisible();

  // Mi espacio: a button to her page instead of the plain audio.
  await page.goto("/miembros#personalizada");
  const section = page.locator("#personalizada");
  await expect(section.getByRole("heading", { name: "Tu meditación, Lucía" })).toBeVisible();
  await expect(section.locator("audio")).toHaveCount(0);
  const scene = page.waitForResponse((r) => r.url().endsWith(`/api/escenas/personalizada/${row!.id}`));
  await section.getByRole("link", { name: "Escuchar tu meditación" }).click();
  await expect(page).toHaveURL(new RegExp(`/miembros/mi-meditacion/${row!.id}$`));
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Tu meditación personalizada");
  await expect(page.getByRole("heading", { level: 2, name: "Conectar con lo divino" })).toBeVisible();
  const sceneRes = await scene;
  expect(sceneRes.status()).toBe(200);
  expect(sceneRes.headers()["content-security-policy"]).toContain("sandbox allow-scripts");
  const sceneHtml = await sceneRes.text();
  expect(sceneHtml).toContain("addEventListener('message'");
  expect(sceneHtml).not.toContain("voz-v2.mp4");
  await expect(page.locator("iframe[title='Escena']")).toHaveAttribute("sandbox", "allow-scripts");
  // Her own music first, as in the package.
  await expect(page.locator("select")).toHaveValue("own");

  const voice = page.waitForResponse((r) => r.url().endsWith(`/api/media/personalizada/${row!.id}`));
  const music = page.waitForResponse((r) => r.url().endsWith(`/api/media/personalizada/${row!.id}?parte=musica`));
  await page.getByRole("button", { name: "Empezar" }).click();
  expect((await voice).status()).toBe(200);
  expect((await music).status()).toBe(200);
  await expect(page.getByRole("button", { name: "Pausar" })).toBeVisible();
  await expect(page.locator("[aria-live='polite']")).toContainText("Conectar con lo divino");
  await expect(page.locator("[data-corner]")).toHaveText("© Sanando con Hellen · Ana");

  // Nobody else: no page, no scene, no voice, no music.
  const stranger = await browser.newContext();
  await signInContext(stranger, baseURL!, (await createMember()).id);
  const other = await stranger.newPage();
  expect((await other.goto(`/miembros/mi-meditacion/${row!.id}`))?.status()).toBe(404);
  for (const path of [`/api/escenas/personalizada/${row!.id}`, `/api/media/personalizada/${row!.id}`, `/api/media/personalizada/${row!.id}?parte=musica`]) {
    expect((await other.request.get(path)).status(), path).toBe(404);
  }
  await Promise.all([member.close(), admin.close(), stranger.close()]);
});

test("one count for everything: a shop purchase plus Premium's 3, and buying more only once all are asked for", async ({ browser, baseURL }) => {
  const m = await createMember({ keys: ["catalog", "breathing", "sounds", "custom_meditation"] });
  const db = testDb();
  const [sub] = await db
    .insert(schema.subscriptions)
    .values({ userId: m.id, planKey: "premium_yearly", tier: "premium", period: "yearly", status: "active", hotmartSubscriberCode: `E2E-${m.id}` })
    .returning({ id: schema.subscriptions.id });
  const [order] = await db.insert(schema.orders).values({ userId: m.id, serviceKey: "custom_meditation", status: "approved", hotmartTransaction: `HP-BAL-${m.id.slice(0, 8)}` }).returning({ id: schema.orders.id });
  const context = await browser.newContext();
  await signInContext(context, baseURL!, m.id);
  const page = await context.newPage();
  await page.goto("/miembros#personalizada");
  await expect(page.locator("[data-balance]")).toHaveText("Te quedan 4 meditaciones personalizadas por pedir: 1 de tu compra y 3 de Premium.");
  await expect(page.getByText("¿Quieres otra meditación personalizada?")).toHaveCount(0);

  // Every one asked for (the shop one and Premium's three): the shop opens again, also in Premium.
  const now = new Date();
  const brief = (i: number) => ({ userId: m.id, callName: "Sol", intention: "Quiero dormir mejor cada noche.", briefAt: now, dueAt: now, cycleStart: new Date(now.getTime() + i * 1000) });
  await db.insert(schema.customMeditations).values({ ...brief(0), orderId: order!.id, orderSlot: 0, cycleStart: null });
  await db.insert(schema.customMeditations).values([1, 2, 3].map((i) => ({ ...brief(i), subscriptionId: sub!.id })));
  await page.reload();
  await expect(page.locator("[data-balance]")).toHaveCount(0);
  const section = page.locator("#personalizada");
  await expect(section.getByText("¿Quieres otra meditación personalizada?")).toBeVisible();
  await expect(section.getByRole("link", { name: "Paquete de 3 · 65 USD" })).toHaveAttribute("href", "/antes-de-pagar/custom_pack");
  await context.close();
});

test("pedir un cambio: the person writes it, Hellen gets it by email, marks it answered, another can be sent", async ({ browser, baseURL }) => {
  const b = await buyer();
  const now = Date.now();
  const [row] = await testDb()
    .insert(schema.customMeditations)
    .values({ orderId: b.orderId, orderSlot: 1, userId: b.id, callName: "Luz", intention: "Quiero soltar el miedo", briefAt: new Date(now), dueAt: new Date(now + 8 * 86_400_000) })
    .returning({ id: schema.customMeditations.id });
  const context = await browser.newContext();
  await signInContext(context, baseURL!, b.id);
  const page = await context.newPage();
  await page.goto("/miembros#personalizada");
  await page.locator("#personalizada").getByRole("link", { name: "Pedir un cambio" }).click();
  await expect(page).toHaveURL(new RegExp(`/miembros/formulario/${row!.id}#cambio$`));
  const box = page.locator("#cambio");
  await expect(box).toContainText("en un máximo de 5 días");
  await box.getByLabel("¿Qué quieres cambiar?").fill("corto");
  await box.getByRole("button", { name: "Enviar mi cambio a Hellen" }).click();
  await expect(box.getByRole("alert")).toContainText("un poco más");
  await box.getByLabel("¿Qué quieres cambiar?").fill("Me equivoqué: quiero que me llames Luz María.");
  await box.getByRole("button", { name: "Enviar mi cambio a Hellen" }).click();
  await expect(box.getByRole("status")).toContainText("te responderá a tu correo a más tardar el");

  // The team gets it; replying goes straight to the person.
  const mail = (await lastEmailTo("ventas-e2e@prueba.test", /Pedido de cambio de la meditación de Luz/)) as { text: string; replyTo?: string };
  expect(mail.text).toContain("quiero que me llames Luz María");
  expect(mail.replyTo).toBe(b.email);

  // One at a time.
  await page.reload();
  await expect(box).toContainText("Hellen recibió tu pedido");
  await expect(box.getByRole("button", { name: "Enviar mi cambio a Hellen" })).toHaveCount(0);

  // Hellen marks it answered in the panel.
  const admin = await browser.newContext();
  await adminContext(admin, baseURL!);
  const ap = await admin.newPage();
  await ap.goto("/admin");
  await expect(ap.getByText(/pedido\(s\) de cambio sin responder/)).toBeVisible();
  await ap.goto("/admin/personalizadas");
  await expect(ap.getByRole("row", { name: new RegExp(b.email) })).toContainText("Cambio pedido");
  await ap.goto(`/admin/personalizadas/${row!.id}`);
  const changes = ap.locator("#cambios");
  await expect(changes).toContainText("quiero que me llames Luz María");
  await changes.getByRole("button", { name: "Marcar como respondido" }).click();
  await expect(changes).toContainText("respondido el");
  await expect(changes.getByRole("button", { name: "Marcar como respondido" })).toHaveCount(0);

  await page.reload();
  await expect(box.getByRole("button", { name: "Enviar mi cambio a Hellen" })).toBeVisible();
  await box.getByText("Tus pedidos anteriores (1)").click();
  await expect(box).toContainText("quiero que me llames Luz María");
  await Promise.all([context.close(), admin.close()]);
});

test("an MP4 with images is delivered as video; one with only sound stays an audio player", async ({ browser, baseURL }) => {
  const admin = await browser.newContext();
  await adminContext(admin, baseURL!);
  const panel = await admin.newPage();
  const deliverFile = async (file: string) => {
    const b = await buyer();
    const now = Date.now();
    const [row] = await testDb()
      .insert(schema.customMeditations)
      .values({ orderId: b.orderId, orderSlot: 1, userId: b.id, callName: "Andrea", intention: "Quiero soltar el miedo", briefAt: new Date(now), dueAt: new Date(now + 8 * 86_400_000) })
      .returning({ id: schema.customMeditations.id });
    await panel.goto(`/admin/personalizadas/${row!.id}`);
    await panel.getByLabel("Paquete de la meditación (.zip), el video (MP4) o solo el audio").setInputFiles(file);
    await panel.getByRole("button", { name: "Subir y entregar" }).click();
    await expect(panel.getByText("¡Entregada! Le enviamos un correo a la persona.")).toBeVisible();
    const [saved] = await testDb().select().from(schema.customMeditations).where(eq(schema.customMeditations.id, row!.id));
    const member = await browser.newContext();
    await signInContext(member, baseURL!, b.id);
    const page = await member.newPage();
    await page.goto("/miembros#personalizada");
    await expect(page.getByRole("heading", { name: "Tu meditación, Andrea" })).toBeVisible();
    return { key: saved!.mediaKey!, page, member, id: row!.id };
  };

  const video = await deliverFile("tests/fixtures/upload/video-corto.mp4");
  expect(video.key).toMatch(/\.mp4$/);
  const player = video.page.locator("#personalizada video[data-custom-video]");
  await expect(player).toBeVisible();
  await expect(player).toHaveAttribute("controlslist", /nodownload/);
  await expect(video.page.locator("#personalizada audio")).toHaveCount(0);
  // It really plays: the browser reads its picture.
  await expect.poll(() => player.evaluate((v: HTMLVideoElement) => v.videoWidth)).toBeGreaterThan(0);
  await panel.goto(`/admin/personalizadas/${video.id}`);
  await expect(panel.locator("video")).toBeVisible();

  const audio = await deliverFile("tests/fixtures/upload/solo-audio.mp4");
  expect(audio.key).toMatch(/\.m4a$/);
  await expect(audio.page.locator("#personalizada audio")).toBeVisible();
  await expect(audio.page.locator("#personalizada video")).toHaveCount(0);
  await Promise.all([admin.close(), video.member.close(), audio.member.close()]);
});

test("panel: a courtesy reads as courtesy (not «Cancelada»), counts per person, and an older delivered one is archived", async ({ browser, baseURL }) => {
  const m = await createMember({ keys: ["catalog", "breathing", "sounds", "custom_meditation"] });
  const now = Date.now();
  const [sub] = await testDb()
    .insert(schema.subscriptions)
    .values({ userId: m.id, planKey: "premium_yearly", tier: "premium", period: "yearly", status: "canceled", hotmartSubscriberCode: `cortesia:${m.id}`, currentPeriodEnd: new Date(now + 300 * 86_400_000), createdAt: new Date(now - 40 * 86_400_000) })
    .returning({ id: schema.subscriptions.id });
  const day = 86_400_000;
  const [older, newer] = await testDb()
    .insert(schema.customMeditations)
    .values([
      { subscriptionId: sub!.id, userId: m.id, callName: "Andrea", intention: "La primera", cycleStart: new Date(now - 40 * day), briefAt: new Date(now - 30 * day), dueAt: new Date(now - 22 * day), deliveredAt: new Date(now - 25 * day), mediaKey: "personalizadas/x/a.mp4" },
      { subscriptionId: sub!.id, userId: m.id, callName: "Andrea", intention: "La segunda", cycleStart: new Date(now - 39 * day), briefAt: new Date(now - day), dueAt: new Date(now + 7 * day) },
    ])
    .returning({ id: schema.customMeditations.id });
  const admin = await browser.newContext();
  await adminContext(admin, baseURL!);
  const panel = await admin.newPage();

  await panel.goto(`/admin/personalizadas/${newer!.id}`);
  await expect(panel.locator("[data-origin]")).toHaveText("Cortesía · Premium anual");
  await expect(panel.locator("[data-access-state]")).toHaveText(/^Activa hasta el /);
  await expect(panel.getByText("Cancelada", { exact: false })).toHaveCount(0);
  await expect(panel.locator("[data-person-count=delivered] strong")).toHaveText("1");
  await expect(panel.locator("[data-person-count=to-create] strong")).toHaveText("1");
  await expect(panel.locator("[data-person-count=to-ask] strong")).toHaveText("1");
  await expect(panel.getByRole("link", { name: "Para Andrea" })).toHaveAttribute("href", `/admin/personalizadas/${older!.id}`);

  // The main list shows the new one; the older delivered one is under «Archivadas».
  await panel.goto("/admin/personalizadas");
  await expect(panel.locator(`a[href="/admin/personalizadas/${newer!.id}"]`)).toHaveCount(1);
  await expect(panel.locator(`a[href="/admin/personalizadas/${older!.id}"]`)).toHaveCount(0);
  await expect(panel.getByRole("row", { name: new RegExp(m.email) })).toContainText("Cortesía");
  await panel.getByRole("link", { name: /^Archivadas/ }).click();
  await expect(panel).toHaveURL(/vista=archivadas/);
  await expect(panel.locator(`a[href="/admin/personalizadas/${older!.id}"]`)).toHaveCount(1);
  await expect(panel.locator(`a[href="/admin/personalizadas/${newer!.id}"]`)).toHaveCount(0);
  await panel.goto(`/admin/personalizadas/${older!.id}`);
  await expect(panel.getByText("Archivada: la persona ya pidió una meditación más nueva.")).toBeVisible();

  // The member still has both.
  const member = await browser.newContext();
  await signInContext(member, baseURL!, m.id);
  const page = await member.newPage();
  await page.goto("/miembros#personalizada");
  await expect(page.locator("#personalizada")).toContainText("Hellen está creando tu meditación");
  await expect(page.locator("#personalizada video, #personalizada audio")).toHaveCount(1);
  await Promise.all([admin.close(), member.close()]);
});
