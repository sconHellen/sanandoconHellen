import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { canAccess } from "../../lib/media/breathing-assets.ts";
import { resolveMeditationAsset, soundKey, type MeditationMediaIndex } from "../../lib/media/meditation-assets.ts";

const data = JSON.parse(readFileSync(new URL("../../content/meditations.json", import.meta.url), "utf8"));
const index: MeditationMediaIndex = {
  voices: Object.fromEntries(Object.values<{ id: string; file: string }>(data.meditations).map((m) => [m.id, m.file])),
  sounds: Object.fromEntries(data.sounds.map((s: { id: string; file: string }) => [s.id, s.file])),
  giftMeditation: "gratitud",
  giftSound: data.meditations.gratitud.sug,
};
const none = { gift: false, breathing: false };
const gift = { gift: true, breathing: false };
const plan = { gift: false, breathing: true };

test("data: 6 groups in the hub order, 12 meditations with voice files, 2 pending groups", () => {
  assert.deepEqual(data.groups.map((g: { title: string }) => g.title), ["Entrar en calma", "Sanar", "Manifestar", "Espacio divino", "Mañanas cortas", "Noches"]);
  assert.equal(Object.keys(data.meditations).length, 12);
  for (const m of Object.values<{ file: string; ch: unknown[]; ln: unknown[]; end: number }>(data.meditations)) {
    assert.match(m.file, /\.mp4$/);
    assert.ok(m.ch.length > 0 && m.ln.length > 0 && m.end > 0);
  }
  const pending = data.groups.flatMap((g: { pending: unknown[] }) => g.pending);
  assert.equal(pending.length, 7);
});

test("keys: versioned voice names and shared music", () => {
  assert.equal(resolveMeditationAsset(["voz", "mama"], index)?.key, "meditaciones/voz/mama-v2.mp4");
  assert.equal(resolveMeditationAsset(["fondo", "rio"], index)?.key, "respiraciones/fondos/rio-sereno.mp3");
  assert.equal(resolveMeditationAsset(["fondo", "amanecer"], index)?.key, "meditaciones/fondos/amanecer-con-pajaros.mp4");
  assert.equal(soundKey("x.mp4"), "meditaciones/fondos/x.mp4");
});

test("unknown or tricky paths never resolve", () => {
  for (const bad of [["voz"], ["voz", "escalera"], ["voz", "../x"], ["voz", "constructor"], ["voz", "__proto__"], ["fondo", "nope"], ["escenas", "gratitud"], ["voz", "gratitud", "x"]]) {
    assert.equal(resolveMeditationAsset(bad, index), null, bad.join("/"));
  }
});

test("gift opens only 'Gratitud' and its suggested sound; a plan opens everything", () => {
  const voz = (id: string) => resolveMeditationAsset(["voz", id], index)!;
  const fondo = (id: string) => resolveMeditationAsset(["fondo", id], index)!;
  assert.equal(canAccess(voz("gratitud"), none), false);
  assert.equal(canAccess(voz("gratitud"), gift), true);
  assert.equal(canAccess(fondo(index.giftSound), gift), true);
  assert.equal(canAccess(voz("mama"), gift), false);
  assert.equal(canAccess(fondo("ola"), gift), false);
  for (const id of Object.keys(index.voices)) assert.equal(canAccess(voz(id), plan), true);
});
