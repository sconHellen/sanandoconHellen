/**
 * Prepares ALL the site's audio for upload, from Hellen's folder as it comes.
 *
 *   npm run media:prepare -- <carpeta>
 *   npm run media:prepare -- "F:\Audios Sanando con Hellen"
 *
 * Looks through the folder and its subfolders (file names may carry a prefix, there may be
 * several versions, songs may be repeated in several folders; anything inside a folder called
 * "descartadas" is skipped) and decides which file becomes each object in storage
 * (lib/media/organize.ts; layout in lib/media/keys.ts). Voices are chosen by length against the
 * design timings; anything uncertain is reported and left out, never guessed.
 *
 * Writes ./media-out (ready for `npm run media:upload`), ./media-informe.txt and
 * content/breathing-audio.json. The breathing intros and closing words are cut LOSSLESSLY from
 * intros-v5.mp3 (whole MP3 frames copied byte-for-byte); everything else is copied unchanged.
 */
import { createHash } from "node:crypto";
import { copyFileSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { BREATHINGS, CLOSE_SOURCE, INTRO_SOURCE, SONGS } from "../../content/breathing.ts";
import { CLOSE_KEY, introKey, WORDS_KEY } from "../../lib/media/keys.ts";
import { cutMp3, parseMp3 } from "../../lib/media/mp3.ts";
import { mp4Duration } from "../../lib/media/mp4.ts";
import { type LocalFile, planOrganize } from "../../lib/media/organize.ts";

const OUT = "media-out";
const REPORT = "media-informe.txt";
const src = process.argv[2];
if (!src) {
  console.error("Uso: npm run media:prepare -- <carpeta con todos los audios>");
  process.exit(1);
}

const data = JSON.parse(readFileSync("content/meditations.json", "utf8")) as {
  meditations: Record<string, { id: string; n: string; group: string; file: string; end: number }>;
  sounds: { file: string }[];
};
const soundFiles = [...new Set([...SONGS.map((s) => s.file), ...data.sounds.map((s) => s.file)])];

// 1. Read every audio once: hash (to spot copies) and, for .mp4, its length.
const files: LocalFile[] = [];
const walk = (dir: string) => {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    const st = statSync(full);
    if (st.isDirectory()) walk(full);
    else if (/\.(mp3|mp4|m4a)$/i.test(name) && !name.startsWith("._")) {
      const buf = readFileSync(full);
      files.push({
        path: relative(src, full).split(sep).join("/"),
        size: st.size,
        hash: createHash("md5").update(buf).digest("hex"),
        duration: /\.(mp4|m4a)$/i.test(name) ? mp4Duration(buf) : null,
      });
    }
  }
};
console.log(`Leyendo ${src} …`);
walk(src);

// 2. Decide.
const plan = planOrganize(files, { meditations: Object.values(data.meditations), sounds: soundFiles });

// 3. Write media-out.
rmSync(OUT, { recursive: true, force: true });
const outputs: Record<string, string> = {};
const write = (key: string, bytes: Uint8Array) => {
  const path = join(OUT, key);
  mkdirSync(join(path, ".."), { recursive: true });
  writeFileSync(path, bytes);
  outputs[key] = createHash("sha256").update(bytes).digest("hex");
};
const copy = (from: string, key: string) => {
  const path = join(OUT, key);
  mkdirSync(join(path, ".."), { recursive: true });
  copyFileSync(join(src, from), path);
  outputs[key] = createHash("sha256").update(readFileSync(path)).digest("hex");
};

for (const c of plan.copies) copy(c.from, c.key);

let introsManifest: Record<string, { clip: [number, number] }> | null = null;
let closeClip: [number, number] | null = null;
if (plan.words) {
  copy(plan.words, "originales/palabras-v3.mp3");
  copy(plan.words, WORDS_KEY);
}
if (plan.intros) {
  copy(plan.intros, "originales/intros-v5.mp3");
  const bytes = new Uint8Array(readFileSync(join(src, plan.intros)));
  const info = parseMp3(bytes);
  introsManifest = {};
  for (const b of BREATHINGS) {
    const [start, end] = INTRO_SOURCE[b.intro]!;
    const cut = cutMp3(info, bytes, start, end);
    write(introKey(b.id), cut.bytes);
    introsManifest[b.id] = { clip: cut.clip };
  }
  const close = cutMp3(info, bytes, CLOSE_SOURCE[0], CLOSE_SOURCE[1]);
  write(CLOSE_KEY, close.bytes);
  closeClip = close.clip;
}
if (introsManifest && closeClip && plan.words) {
  const manifest = {
    generatedFrom: { intros: "intros-v5.mp3", words: "palabras-v3.mp3" },
    intros: introsManifest,
    close: { clip: closeClip },
    files: Object.fromEntries(Object.entries(outputs).filter(([k]) => k.startsWith("respiraciones/") || k.startsWith("originales/"))),
  };
  writeFileSync("content/breathing-audio.json", JSON.stringify(manifest, null, 2) + "\n");
}

// 4. Report.
const lines: string[] = [];
const say = (s = "") => lines.push(s);
const total = Object.keys(outputs).reduce((n, k) => n + statSync(join(OUT, k)).size, 0);
say(`Listo: ${Object.keys(outputs).length} archivos en ./${OUT} (${(total / 1048576).toFixed(1)} MB), de ${files.length} audios leídos.`);
say();
say("ELEGIDOS");
for (const c of [...plan.copies].sort((a, b) => a.key.localeCompare(b.key))) say(`  ✓ ${c.key}  ←  ${c.from}${c.note ? `\n      ⚠ ${c.note}` : ""}`);
if (plan.intros) say(`  ✓ respiraciones/intros/ (22) y cierre  ←  ${plan.intros}`);
if (plan.words) say(`  ✓ ${WORDS_KEY}  ←  ${plan.words}`);
if (plan.doubts.length) {
  say();
  say("DUDOSOS (no se prepararon; deja solo el bueno o mueve los demás a una carpeta «descartadas» y vuelve a correr)");
  for (const d of plan.doubts) say(`  ? ${d}`);
}
if (plan.missing.length) {
  say();
  say("FALTAN");
  for (const m of plan.missing) say(`  ✗ ${m}`);
}
if (plan.ignored.length) {
  say();
  say("NO SE USAN");
  for (const i of plan.ignored) say(`  · ${i.path}  (${i.why})`);
}
say();
say(plan.doubts.length || plan.missing.length ? "Puedes subir lo que está listo (npm run media:upload) y completar lo demás después." : "Todo listo. Ahora: npm run media:upload");
writeFileSync(REPORT, lines.join("\n") + "\n");
console.log(lines.join("\n"));
console.log(`\nEl informe quedó también en ${REPORT}`);
