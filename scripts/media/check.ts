/**
 * Checks that every audio the site needs is in the private R2 bucket and, optionally, which
 * local files (loose or inside .zip packages) are already there.
 *
 *   npm run media:revisar                      → only lists what the site needs and what is missing
 *   npm run media:revisar -- <carpeta>          → also opens every .zip and audio file in <carpeta>
 *   npm run media:revisar -- "C:\Descargas\Audios"
 *
 * Reads R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET and (optional)
 * R2_JURISDICTION from the environment or .env.local (never committed). Read-only: it never
 * uploads or deletes anything. Nothing is extracted to disk; zips are read in memory.
 */
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { basename, join, relative } from "node:path";
import { BREATHINGS, SONGS } from "../../content/breathing.ts";
import { AUDIO_EXT, type CatalogueData, expectedKeys, matchFile } from "../../lib/media/media-check.ts";
import { r2HostFromEnv } from "../../lib/media/r2.ts";
import { presignUrl } from "../../lib/media/sigv4.ts";
import { listZip } from "../../lib/media/zip.ts";

function loadEnvLocal() {
  if (!existsSync(".env.local")) return;
  for (const line of readFileSync(".env.local", "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (m && !process.env[m[1]!]) process.env[m[1]!] = m[2]!.replace(/^["']|["']$/g, "");
  }
}
loadEnvLocal();

const need = ["R2_ACCOUNT_ID", "R2_ACCESS_KEY_ID", "R2_SECRET_ACCESS_KEY", "R2_BUCKET"] as const;
const missingEnv = need.filter((k) => !process.env[k]);
if (missingEnv.length) {
  console.error("Faltan variables (ponlas en .env.local): " + missingEnv.join(", "));
  process.exit(1);
}
const host = r2HostFromEnv();
if (!host) {
  console.error("R2_ACCOUNT_ID no parece válido (deben ser 32 caracteres hexadecimales) o R2_JURISDICTION tiene un valor raro.");
  process.exit(1);
}
const bucket = process.env.R2_BUCKET!.trim();
const folder = process.argv[2];
if (folder && !existsSync(folder)) {
  console.error(`No encuentro la carpeta: ${folder}`);
  process.exit(1);
}

const json = JSON.parse(readFileSync("content/meditations.json", "utf8")) as {
  meditations: Record<string, { id: string; n: string; file: string; music?: string }>;
  sounds: { id: string; n: string; file: string }[];
};
const data: CatalogueData = {
  meditations: Object.values(json.meditations),
  sounds: json.sounds,
  songs: SONGS,
  breathings: BREATHINGS.map((b) => ({ id: b.id, n: b.n })),
};

const head = (key: string) =>
  presignUrl({
    method: "HEAD",
    host: host!,
    path: `/${bucket}/${key}`,
    region: "auto",
    accessKeyId: process.env.R2_ACCESS_KEY_ID!.trim(),
    secretAccessKey: process.env.R2_SECRET_ACCESS_KEY!.trim(),
    expiresSeconds: 600,
  });

interface Remote {
  exists: boolean;
  size?: number;
  etag?: string;
}

const HELP: Record<number, string> = {
  403: "Cloudflare rechazó la clave (403). Revisa R2_ACCESS_KEY_ID y R2_SECRET_ACCESS_KEY, y que la clave pueda leer el bucket.",
  400: "Cloudflare respondió 400. Si el bucket tiene jurisdicción (por ejemplo EU), agrega R2_JURISDICTION=eu en .env.local.",
};

async function stat(key: string): Promise<Remote> {
  for (let attempt = 1; ; attempt++) {
    try {
      const res = await fetch(head(key), { method: "HEAD" });
      if (res.status === 404) return { exists: false };
      if (res.ok) {
        return { exists: true, size: Number(res.headers.get("content-length") ?? 0), etag: res.headers.get("etag")?.replace(/"/g, "") };
      }
      console.error(HELP[res.status] ?? `Cloudflare respondió ${res.status} al revisar ${key}.`);
      process.exit(1);
    } catch (e) {
      if (attempt >= 4) throw e;
      await new Promise((r) => setTimeout(r, 500 * 2 ** attempt));
    }
  }
}

const mb = (n?: number) => (n === undefined ? "" : `${(n / 1048576).toFixed(1)} MB`);
const remote = new Map<string, Remote>();
async function statAll(keys: string[]) {
  const todo = keys.filter((k) => !remote.has(k));
  for (let i = 0; i < todo.length; i += 8) {
    const batch = todo.slice(i, i + 8);
    const res = await Promise.all(batch.map(stat));
    batch.forEach((k, j) => remote.set(k, res[j]!));
  }
}

// 1. What the site needs.
const expected = expectedKeys(data);
await statAll(expected.map((e) => e.key));
console.log(`\nBucket "${bucket}": ${expected.length} audios que usa el sitio\n`);
const groups = [...new Set(expected.map((e) => e.group))];
let missing = 0;
for (const g of groups) {
  const items = expected.filter((e) => e.group === g);
  const ok = items.filter((e) => remote.get(e.key)!.exists).length;
  console.log(`${ok === items.length ? "✓" : "✗"} ${g}: ${ok}/${items.length}`);
  for (const e of items) {
    const r = remote.get(e.key)!;
    if (!r.exists) {
      missing++;
      console.log(`    ✗ falta  ${e.key}  (${e.label})`);
    }
  }
}

// 2. Local files, loose or inside zips.
if (folder) {
  interface Local {
    path: string;
    size: number;
    read: () => Buffer;
  }
  const locals: Local[] = [];
  const skipped: string[] = [];
  const walk = (dir: string) => {
    for (const n of readdirSync(dir)) {
      const full = join(dir, n);
      const st = statSync(full);
      if (st.isDirectory()) walk(full);
      else if (/\.zip$/i.test(n)) {
        if (st.size > 2 * 1024 ** 3) {
          skipped.push(`${relative(folder, full)} (más de 2 GB: descomprímelo y vuelve a correr)`);
          continue;
        }
        try {
          const zipBuf = readFileSync(full);
          for (const e of listZip(zipBuf)) {
            if (AUDIO_EXT.test(e.name) && !basename(e.name).startsWith("._")) {
              locals.push({ path: `${relative(folder, full)}/${e.name}`, size: e.size, read: e.read });
            }
          }
        } catch (err) {
          skipped.push(`${relative(folder, full)} (${(err as Error).message})`);
        }
      } else if (/\.(rar|7z)$/i.test(n)) skipped.push(`${relative(folder, full)} (descomprímelo primero: solo leo .zip)`);
      else if (AUDIO_EXT.test(n) && !n.startsWith("._")) locals.push({ path: relative(folder, full), size: st.size, read: () => readFileSync(full) });
    }
  };
  walk(folder);

  const matches = locals.map((l) => ({ l, m: matchFile(l.path, data) }));
  await statAll(matches.flatMap(({ m }) => (m.kind === "unknown" ? [] : m.keys)));

  console.log(`\nArchivos en ${folder}: ${locals.length}\n`);
  const counts = { same: 0, diff: 0, absent: 0, unknown: 0 };
  for (const { l, m } of matches) {
    if (m.kind === "unknown") {
      counts.unknown++;
      console.log(`?  ${l.path}  → ${m.reason}`);
      continue;
    }
    const rs = m.keys.map((k) => remote.get(k)!);
    const present = rs.filter((r) => r.exists).length;
    if (m.kind === "source") {
      const tag = present === m.keys.length ? "✓" : "✗";
      if (present < m.keys.length) counts.absent++;
      else counts.same++;
      console.log(`${tag}  ${l.path}  → ${m.label}: ${present}/${m.keys.length} en R2 (se generan con media:prepare)`);
      continue;
    }
    const r = rs[0]!;
    if (!r.exists) {
      counts.absent++;
      console.log(`✗  ${l.path}  → falta en R2: ${m.keys[0]}  (${m.label})`);
      continue;
    }
    // Large uploads are multipart: their ETag is not an MD5 ("…-3"), so compare the size.
    const same = r.etag?.includes("-") ? l.size === r.size : createHash("md5").update(l.read()).digest("hex") === r.etag;
    if (same) {
      counts.same++;
      console.log(`✓  ${l.path}  → igual en R2 (${m.keys[0]})`);
    } else {
      counts.diff++;
      console.log(`≠  ${l.path}  → en R2 hay otra versión: ${mb(l.size)} aquí, ${mb(r.size)} en R2 (${m.keys[0]})`);
    }
  }
  for (const s of skipped) console.log(`!  ${s}`);
  console.log(
    `\nResumen de la carpeta: ${counts.same} iguales · ${counts.diff} con otra versión · ${counts.absent} faltan en R2 · ${counts.unknown} sin identificar` +
      (skipped.length ? ` · ${skipped.length} sin leer` : ""),
  );
  if (counts.diff) console.log("  «Otra versión» es normal si media:prepare los recortó o convirtió; si no, revísalos.");
}

console.log(missing ? `\nFaltan ${missing} audios en R2.` : "\nTodo lo que usa el sitio está en R2.");
process.exit(missing ? 2 : 0);
