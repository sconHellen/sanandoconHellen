import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { SONGS } from "../../content/breathing.ts";
import { mp4Duration } from "../../lib/media/mp4.ts";
import { type LocalFile, planOrganize } from "../../lib/media/organize.ts";

const json = JSON.parse(readFileSync(new URL("../../content/meditations.json", import.meta.url), "utf8"));
const meditations = Object.values<{ id: string; n: string; group: string; file: string; end: number }>(json.meditations);
const sounds = [...new Set([...SONGS.map((s) => s.file), ...json.sounds.map((s: { file: string }) => s.file)])];
const data = { meditations, sounds };
const end = (id: string) => json.meditations[id].end as number;

function box(type: string, body: Buffer) {
  const h = Buffer.alloc(8);
  h.writeUInt32BE(8 + body.length, 0);
  h.write(type, 4, "latin1");
  return Buffer.concat([h, body]);
}

test("mp4Duration reads the movie header (v0 and v1), wherever moov is", () => {
  const mvhd0 = Buffer.alloc(100);
  mvhd0.writeUInt32BE(1000, 12);
  mvhd0.writeUInt32BE(1817250, 16);
  const file = Buffer.concat([box("ftyp", Buffer.from("isom0000")), box("mdat", Buffer.alloc(50)), box("moov", box("mvhd", mvhd0))]);
  assert.equal(mp4Duration(file), 1817.25);
  const mvhd1 = Buffer.alloc(112);
  mvhd1[0] = 1;
  mvhd1.writeUInt32BE(48000, 20);
  mvhd1.writeBigUInt64BE(48000n * 600n, 24);
  assert.equal(mp4Duration(Buffer.concat([box("moov", box("mvhd", mvhd1))])), 600);
  assert.equal(mp4Duration(Buffer.from("not an mp4 file at all")), null);
});

// Hellen's folders, as listed with `tree /F` (2026-12-08): prefixes, versions, repeated songs.
function folder(): LocalFile[] {
  const out: LocalFile[] = [];
  let n = 0;
  const add = (path: string, duration?: number, hash?: string) => out.push({ path, size: 1, hash: hash ?? `h${n++}`, duration });
  add("Respirar/espacio_respirar_meditar-intros-v4.mp3");
  add("Respirar/espacio_respirar_meditar-intros-v5.mp3");
  add("Respirar/espacio_respirar_meditar-palabras-v3.mp3");
  add("Respirar/espacio_respirar_meditar-fondo.mp3");
  for (const s of sounds) {
    add(`Respirar/fondos/espacio_respirar_meditar-${s}`, undefined, `song-${s}`);
    add(`Noches/fondos/meditaciones_sonidos_${s}`, undefined, `song-${s}`);
  }
  for (const m of meditations) {
    if (["mama", "trabajo", "papa"].includes(m.id)) continue;
    add(`${m.group}/${m.n}/meditaciones_sonidos_voz.mp4`, m.end + 0.4);
    add(`${m.group}/${m.n}/meditaciones_sonidos_musica.mp4`, m.end + 20);
  }
  // Sanando a mamá: three voices; the site's timings are those of v2.
  add("Sanar/Sanando a mamá/meditaciones_sonidos_voz.mp4", end("mama") - 60);
  add("Sanar/Sanando a mamá/meditaciones_sonidos_voz-v2.mp4", end("mama") + 0.2, "mama-v2");
  add("Sanar/Sanando a mamá/meditaciones_sonidos_voz-v6.mp4", end("mama") + 45);
  add("Sanar/voz/espacios_sonidos_mama-v2.mp4", end("mama") + 0.2, "mama-v2");
  add("Sanar/Sanando a mamá/meditaciones_sonidos_musica.mp4", end("mama") - 50);
  add("Sanar/Sanando a mamá/meditaciones_sonidos_musica-v2.mp4", end("mama") + 15);
  // El trabajo de tus sueños: v2 and v3 have the same length; the design is v3.
  add("Manifestar/El trabajo de tus sueños/meditaciones_sonidos_voz.mp4", end("trabajo") - 90);
  add("Manifestar/El trabajo de tus sueños/meditaciones_sonidos_voz-v2.mp4", end("trabajo") + 1);
  add("Manifestar/El trabajo de tus sueños/meditaciones_sonidos_voz-v3.mp4", end("trabajo") + 0.5);
  add("Manifestar/El trabajo de tus sueños/meditaciones_sonidos_musica.mp4", end("trabajo") + 10);
  add("Manifestar/El trabajo de tus sueños/meditaciones_sonidos_musica-v2.mp4", end("trabajo") + 10.5);
  // Sanando a papá: only one voice, 8 s longer than the design.
  add("Sanar/Sanando a papá/meditaciones_sonidos_voz-v3.mp4", end("papa") + 8);
  add("Sanar/Sanando a papá/meditaciones_sonidos_musica.mp4", end("papa") + 20);
  add("Sanar/descartadas/meditaciones_sonidos_voz.mp4", 1);
  add("Notas/algo raro.mp3");
  return out;
}

test("organize: picks the right version of each audio, once, by length and version", () => {
  const plan = planOrganize(folder(), data);
  const from = (key: string) => plan.copies.find((c) => c.key === key)?.from;

  assert.equal(plan.intros, "Respirar/espacio_respirar_meditar-intros-v5.mp3");
  assert.equal(plan.words, "Respirar/espacio_respirar_meditar-palabras-v3.mp3");
  assert.equal(from("fondos/rio-sereno.mp3"), "Respirar/fondos/espacio_respirar_meditar-rio-sereno.mp3", "copies of a song count once");
  assert.equal(plan.copies.filter((c) => c.key.startsWith("fondos/")).length, sounds.length);

  assert.match(from("meditaciones/sanar/mama/voz.mp4")!, /voz-v2|mama-v2/);
  assert.equal(from("meditaciones/sanar/mama/musica.mp4"), "Sanar/Sanando a mamá/meditaciones_sonidos_musica-v2.mp4");
  assert.equal(from("meditaciones/manifestar/trabajo/voz.mp4"), "Manifestar/El trabajo de tus sueños/meditaciones_sonidos_voz-v3.mp4");
  assert.equal(from("meditaciones/noches/dormir/voz.mp4"), "Noches/Dormir en paz/meditaciones_sonidos_voz.mp4");
  assert.equal(from("meditaciones/mananas-cortas/alegria/musica.mp4"), "Mañanas cortas/Despertar con alegría/meditaciones_sonidos_musica.mp4");

  const papa = plan.copies.find((c) => c.key === "meditaciones/sanar/papa/voz.mp4");
  assert.ok(papa?.note, "a single voice a bit off is used, with a warning");
  assert.equal(plan.copies.filter((c) => c.key.endsWith("/voz.mp4")).length, 19);
  assert.equal(plan.copies.filter((c) => c.key.endsWith("/musica.mp4")).length, 18, "trabajo's two music tracks are too close to choose");
  assert.equal(plan.doubts.length, 1);
  assert.match(plan.doubts[0]!, /El trabajo de tus sueños.*músicas/);
  assert.deepEqual(plan.missing, []);
  assert.ok(plan.ignored.some((i) => i.path.endsWith("intros-v4.mp3")) && plan.ignored.some((i) => i.path.endsWith("-fondo.mp3")));
  assert.ok(plan.ignored.some((i) => i.path === "Notas/algo raro.mp3"));
  assert.ok(!plan.copies.some((c) => c.from.includes("descartadas")));
});

test("organize: never guesses — uncertain voices and missing files are reported", () => {
  const files: LocalFile[] = [
    { path: "Sanar/Amor propio/voz-v2.mp4", size: 1, hash: "a", duration: end("amor") + 1 },
    { path: "Sanar/Amor propio/voz-v3.mp4", size: 1, hash: "b", duration: end("amor") - 1 },
    { path: "Sanar/Cuando pierdes a alguien/voz.mp4", size: 1, hash: "c", duration: end("duelo") + 120 },
  ];
  const plan = planOrganize(files, data);
  assert.equal(plan.copies.length, 0);
  assert.ok(plan.doubts.some((d) => d.startsWith("Amor propio") && d.includes("varias voces")));
  assert.ok(plan.doubts.some((d) => d.startsWith("Cuando pierdes a alguien") && d.includes("ninguna voz")));
  assert.ok(plan.missing.includes("intros-v5.mp3 (las 22 explicaciones y el cierre de las respiraciones)"));
  assert.ok(plan.missing.some((m) => m.startsWith("Miedo al futuro")));
});
