import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { deflateRawSync } from "node:zlib";
import { BREATHINGS, SONGS } from "../../content/breathing.ts";
import { meditationKey } from "../../lib/media/keys.ts";
import { type CatalogueData, expectedKeys, matchFile, normalizeName } from "../../lib/media/media-check.ts";
import { listZip } from "../../lib/media/zip.ts";

const json = JSON.parse(readFileSync(new URL("../../content/meditations.json", import.meta.url), "utf8"));
const data: CatalogueData = {
  meditations: Object.values(json.meditations),
  sounds: json.sounds,
  songs: SONGS,
  breathings: BREATHINGS.map((b) => ({ id: b.id, n: b.n })),
};
const keys = expectedKeys(data).map((k) => k.key);

test("expected keys cover every voice, own music, song, ambience and breathing intro, once", () => {
  assert.equal(new Set(keys).size, keys.length);
  for (const m of data.meditations) {
    assert.ok(keys.includes(meditationKey(m, "voz")), m.id);
    assert.ok(keys.includes(meditationKey(m, "musica")), m.id);
  }
  for (const s of [...SONGS, ...data.sounds]) assert.ok(keys.includes(`fondos/${s.file}`));
  assert.equal(keys.filter((k) => k.startsWith("respiraciones/intros/")).length, BREATHINGS.length);
  assert.ok(keys.includes("respiraciones/palabras.mp3") && keys.includes("respiraciones/cierre.mp3"));
});

test("normalizeName drops accents, case, extension and punctuation", () => {
  assert.equal(normalizeName("Sanando_a_Mamá (1).mp4"), "sanando a mama 1");
  assert.equal(normalizeName("  Río   sereno.MP3"), "rio sereno");
});

test("files are matched by storage name, by source name and by package folder", () => {
  const withMusic = data.meditations.find((m) => m.id === "divino")!;
  const voiceOnly = data.meditations.find((m) => m.id === "piedra")!;

  assert.deepEqual(matchFile("canciones/rio-sereno.mp3", data), { kind: "copy", keys: ["fondos/rio-sereno.mp3"], label: "Río sereno" });
  assert.deepEqual(matchFile("palabras-v3.mp3", data).kind, "copy");
  const src = matchFile("x/intros-v5.mp3", data);
  assert.equal(src.kind, "source");
  assert.equal(src.kind === "source" && src.keys.length, BREATHINGS.length + 1);

  // Package zip named after the title (accents and underscores as Windows leaves them).
  const zipName = withMusic.n.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/ /g, "_") + ".zip";
  assert.deepEqual(matchFile(`${zipName}/voz.mp4`, data), { kind: "copy", keys: [meditationKey(withMusic, "voz")], label: `${withMusic.n} · voz` });
  assert.deepEqual(matchFile(`${zipName}/${withMusic.n}/musica.mp4`, data).kind, "copy");
  assert.deepEqual(matchFile(`${voiceOnly.id}/musica.mp4`, data).kind, "copy");
  assert.deepEqual(matchFile("voz/mama-v2.mp4", data), { kind: "copy", keys: ["meditaciones/sanar/mama/voz.mp4"], label: "Sanando a mamá · voz" });
  assert.equal(matchFile(`Paquete raro/voz.mp4`, data).kind, "unknown");

  // A voice named after its title.
  assert.deepEqual(matchFile(`${voiceOnly.n}.mp4`, data), { kind: "copy", keys: [meditationKey(voiceOnly, "voz")], label: `${voiceOnly.n} · voz` });
  assert.equal(matchFile("nota de voz 12.mp3", data).kind, "unknown");
});

/** Builds a zip with one stored and one deflated file (as zip tools do). */
function makeZip(files: { name: string; body: Buffer; deflate: boolean }[]): Buffer {
  const locals: Buffer[] = [];
  const central: Buffer[] = [];
  let offset = 0;
  for (const f of files) {
    const name = Buffer.from(f.name, "utf8");
    const data = f.deflate ? deflateRawSync(f.body) : f.body;
    const lh = Buffer.alloc(30);
    lh.writeUInt32LE(0x04034b50, 0);
    lh.writeUInt16LE(0x800, 6);
    lh.writeUInt16LE(f.deflate ? 8 : 0, 8);
    lh.writeUInt32LE(data.length, 18);
    lh.writeUInt32LE(f.body.length, 22);
    lh.writeUInt16LE(name.length, 26);
    const ch = Buffer.alloc(46);
    ch.writeUInt32LE(0x02014b50, 0);
    ch.writeUInt16LE(0x800, 8);
    ch.writeUInt16LE(f.deflate ? 8 : 0, 10);
    ch.writeUInt32LE(data.length, 20);
    ch.writeUInt32LE(f.body.length, 24);
    ch.writeUInt16LE(name.length, 28);
    ch.writeUInt32LE(offset, 42);
    locals.push(lh, name, data);
    central.push(ch, name);
    offset += 30 + name.length + data.length;
  }
  const cd = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(files.length, 8);
  end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(cd.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, cd, end]);
}

test("zip reader lists entries and reads stored and deflated files", () => {
  const voice = Buffer.from("voz ".repeat(500));
  const music = Buffer.from([0, 1, 2, 3, 4, 5]);
  const zip = makeZip([
    { name: "Conectar con lo divino/voz.mp4", body: voice, deflate: true },
    { name: "Conectar con lo divino/música.mp4", body: music, deflate: false },
  ]);
  const entries = listZip(zip);
  assert.deepEqual(entries.map((e) => [e.name, e.size]), [
    ["Conectar con lo divino/voz.mp4", voice.length],
    ["Conectar con lo divino/música.mp4", music.length],
  ]);
  assert.ok(entries[0]!.read().equals(voice));
  assert.ok(entries[1]!.read().equals(music));
  assert.throws(() => listZip(Buffer.from("not a zip at all, just some bytes")), /zip válido/);
});
