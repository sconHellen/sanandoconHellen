/**
 * Adds the audio of ONE meditation package (as Hellen's team exports it: a folder with
 * index.html, voz.mp4 and, optionally, musica.mp4) to ./media-out, ready for media:upload.
 *
 *   npm run media:paquete -- <id> <carpeta-del-paquete>
 *   npm run media:paquete -- divino "C:\Descargas\Conectar con lo divino"
 *
 * Files are copied unchanged (same quality). It does not delete anything already in media-out,
 * so media:upload then sends only what is new (identical files are skipped).
 */
import { copyFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const [id, folder] = process.argv.slice(2);
const data = JSON.parse(readFileSync("content/meditations.json", "utf8")) as {
  meditations: Record<string, { n: string; file: string; music?: string }>;
};
const m = id ? data.meditations[id] : undefined;
if (!m || !folder) {
  console.error("Uso: npm run media:paquete -- <id> <carpeta-del-paquete>");
  console.error("Ids disponibles: " + Object.keys(data.meditations).join(", "));
  process.exit(1);
}

/** MP4 files start with a box whose type is "ftyp" (bytes 4–7). */
function looksLikeMp4(path: string): boolean {
  const head = readFileSync(path).subarray(0, 12);
  return head.subarray(4, 8).toString("latin1") === "ftyp";
}

const jobs: [string, string][] = [["voz.mp4", `meditaciones/voz/${m.file}`]];
if (m.music) jobs.push(["musica.mp4", `meditaciones/musica/${m.music}`]);

for (const [name, key] of jobs) {
  const from = join(folder, name);
  if (!existsSync(from)) {
    console.error(`Falta ${name} en ${folder}`);
    process.exit(1);
  }
  if (!looksLikeMp4(from)) {
    console.error(`${name} no parece un archivo .mp4`);
    process.exit(1);
  }
  const to = join("media-out", key);
  mkdirSync(join(to, ".."), { recursive: true });
  copyFileSync(from, to);
  console.log(`  ${name} → ${key}`);
}
console.log(`Listo «${m.n}». Ahora: npm run media:upload`);
