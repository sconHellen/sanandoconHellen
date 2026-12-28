import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { canAccess } from "../../lib/media/breathing-assets.ts";
import { folderName, meditationKey } from "../../lib/media/keys.ts";
import { resolveMeditationAsset, soundKey, type MeditationMediaIndex } from "../../lib/media/meditation-assets.ts";

const data = JSON.parse(readFileSync(new URL("../../content/meditations.json", import.meta.url), "utf8"));
const index: MeditationMediaIndex = {
  voices: Object.fromEntries(Object.values<{ id: string; group: string }>(data.meditations).map((m) => [m.id, meditationKey(m, "voz")])),
  sounds: Object.fromEntries(data.sounds.map((s: { id: string; file: string }) => [s.id, s.file])),
  music: Object.fromEntries(Object.values<{ id: string; group: string }>(data.meditations).map((m) => [m.id, meditationKey(m, "musica")])),
  giftMeditations: ["gratitud", "volver"],
  giftSounds: [data.meditations.gratitud.sug],
};
const none = { gift: false, breathing: false };
const gift = { gift: true, breathing: false };
const plan = { gift: false, breathing: true };

test("data: 6 groups in the hub order, all 19 meditations with voice files, nothing pending", () => {
  assert.deepEqual(data.groups.map((g: { title: string }) => g.title), ["Entrar en calma", "Sanar", "Manifestar", "Espacio divino", "Mañanas cortas", "Noches"]);
  assert.equal(Object.keys(data.meditations).length, 19);
  for (const m of Object.values<{ file: string; ch: unknown[]; ln: unknown[]; end: number }>(data.meditations)) {
    assert.match(m.file, /\.mp4$/);
    assert.ok(m.ch.length > 0 && m.ln.length > 0 && m.end > 0);
  }
  const pending = data.groups.flatMap((g: { pending: unknown[] }) => g.pending);
  assert.equal(pending.length, 0);
});

test("keys: one folder per space and meditation; one shared folder of backgrounds", () => {
  assert.equal(folderName("Mañanas cortas"), "mananas-cortas");
  assert.equal(resolveMeditationAsset(["voz", "mama"], index)?.key, "meditaciones/sanar/mama/voz.mp4");
  assert.equal(resolveMeditationAsset(["musica", "gratitud"], index)?.key, "meditaciones/mananas-cortas/gratitud/musica.mp4");
  assert.equal(resolveMeditationAsset(["fondo", "rio"], index)?.key, "fondos/rio-sereno.mp3");
  assert.equal(resolveMeditationAsset(["fondo", "amanecer"], index)?.key, "fondos/amanecer-con-pajaros.mp4");
  assert.equal(soundKey("x.mp4"), "fondos/x.mp4");
});

test("Espacio divino and Entrar en calma: own music track kept in sync with the voice; plan only except free samples", () => {
  for (const id of ["divino", "angel", "arcangeles", "escalera", "ansiedad", "volver", "futuro"]) {
    const m = data.meditations[id];
    assert.ok(["Espacio divino", "Entrar en calma"].includes(m.group));
    assert.equal(resolveMeditationAsset(["voz", id], index)?.key, `meditaciones/${folderName(m.group)}/${id}/voz.mp4`);
    const music = resolveMeditationAsset(["musica", id], index);
    assert.equal(music?.key, `meditaciones/${folderName(m.group)}/${id}/musica.mp4`);
    // Free samples (one per space) are open to everyone; the rest need a plan.
    assert.ok(music && canAccess(music, gift) === index.giftMeditations.includes(id) && canAccess(music, plan));
    assert.match(m.env, /^[01]+$/);
    assert.ok(Math.abs(m.env.length / 2 - m.end) < 30, "envelope covers the voice");
    for (const [t] of m.ln) assert.ok(t >= 0 && t <= m.end);
  }
  assert.equal(resolveMeditationAsset(["musica", "piedra"], index)?.requires, "plan", "every meditation has its own music");
  assert.equal(resolveMeditationAsset(["musica", "no-existe"], index), null);
});

test("unknown or tricky paths never resolve", () => {
  for (const bad of [["voz"], ["voz", "no-existe"], ["voz", "../x"], ["voz", "constructor"], ["voz", "__proto__"], ["fondo", "nope"], ["escenas", "gratitud"], ["voz", "gratitud", "x"]]) {
    assert.equal(resolveMeditationAsset(bad, index), null, bad.join("/"));
  }
});

test("gift opens only 'Gratitud' and its suggested sound; a plan opens everything", () => {
  const voz = (id: string) => resolveMeditationAsset(["voz", id], index)!;
  const fondo = (id: string) => resolveMeditationAsset(["fondo", id], index)!;
  assert.equal(canAccess(voz("gratitud"), none), false);
  assert.equal(canAccess(voz("gratitud"), gift), true);
  assert.equal(canAccess(fondo(index.giftSounds[0]!), gift), true);
  assert.equal(canAccess(voz("mama"), gift), false);
  assert.equal(canAccess(fondo("ola"), gift), false);
  for (const id of Object.keys(index.voices)) assert.equal(canAccess(voz(id), plan), true);
});

test("spaces: six needs, each mapped to a group; the default free one is a real meditation", async () => {
  const { SPACES } = await import("../../content/spaces.ts");
  const { DEFAULT_FREE_ACCESS, freeOfGroup } = await import("../../lib/catalog/free-access.ts");
  assert.equal(SPACES.length, 6);
  assert.deepEqual(new Set(SPACES.map((s) => s.group)), new Set(data.groups.map((g: { title: string }) => g.title)));
  for (const id of DEFAULT_FREE_ACCESS.free) assert.ok(data.meditations[id], `${id} exists`);
  assert.ok(DEFAULT_FREE_ACCESS.free.includes(DEFAULT_FREE_ACCESS.trial));
  const sanar = data.groups.find((x: { title: string }) => x.title === "Sanar");
  assert.equal(freeOfGroup(sanar.items, DEFAULT_FREE_ACCESS.free), "amor");
  assert.equal(new Set(SPACES.map((s) => s.slug)).size, 6);
});

test("free access chosen in the panel: at least one, the landing's one among them, only real meditations", async () => {
  const { validateFreeAccess } = await import("../../lib/catalog/free-access.ts");
  const known = Object.keys(data.meditations);
  assert.deepEqual(validateFreeAccess(["amor", "dormir", "amor"], "dormir", known), { ok: true, value: { free: ["amor", "dormir"], trial: "dormir" } });
  assert.equal(validateFreeAccess([], "amor", known).ok, false);
  assert.match((validateFreeAccess(["amor"], "dormir", known) as { error: string }).error, /portada/);
  assert.match((validateFreeAccess(["amor", "no-existe"], "amor", known) as { error: string }).error, /no existe/);
});
