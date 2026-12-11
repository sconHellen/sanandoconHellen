/**
 * A personalised meditation delivered as Hellen's package (the same .zip her team exports for the
 * catalog: index.html with the scene and player, the voice and her own music). It becomes what
 * the space player needs (Hellen, 2026-12-11: "que le aparezca el mismo formato de las
 * meditaciones"):
 *
 *  - the voice and music files, untouched;
 *  - the player data read from the page: chapters and on-screen lines (SC), length (END), when
 *    the music ducks (ENV), title and accent colour;
 *  - the embeddable scene: the same page with the stage full screen, no audio of its own, and a
 *    clock driven by the player through postMessage({t}). This is exactly how the 19 catalog
 *    scenes (design/meditaciones/<space>/escenas) were made from her standalone pages.
 *
 * Nothing in the page is executed here: the data is read with a small literal parser.
 */
import { listZip, type ZipEntry } from "../media/zip.ts";

export interface PackagePlayer {
  title: string;
  /** Accent colour (hex). */
  a: string;
  top: number[];
  bot: number[];
  end: number;
  ch: [number, string][];
  ln: [number, string][];
  env?: string;
  /** The package has its own music track. */
  music: boolean;
}

export type UnpackResult =
  | { ok: true; player: PackagePlayer; voice: { name: string; body: Buffer }; music: { name: string; body: Buffer } | null; scene: string }
  | { ok: false; error: string };

/** Same CSS the catalog scenes start with: only the stage, full screen, no cover or overlay. */
export const SCENE_STYLE =
  "<style>html,body{margin:0!important;padding:0!important;overflow:hidden;background:#000}.wrap{max-width:none!important;gap:0!important;margin:0!important}.wrap>*:not(.stage){display:none!important}.stage{position:fixed!important;inset:0!important;width:100vw!important;height:100vh!important;aspect-ratio:auto!important;border-radius:0!important;border:0!important}.overlay,.cover,#cover{display:none!important}</style>";

/** The player's clock inside the scene, as in the catalog scenes. */
export const SCENE_CLOCK =
  "const audio={currentTime:0,paused:true,ended:false,volume:1,duration:0,play(){return Promise.resolve()},pause(){},load(){},addEventListener(){}};addEventListener('message',e=>{if(e.data&&typeof e.data.t==='number')audio.currentTime=e.data.t;});";

const VOICE_LINE = /const\s+audio\s*=\s*document\.getElementById\((['"])voice\1\)\s*;?/;
const DEFAULT_ACCENT = "#f0cf96";
const DEFAULT_TOP = [18, 12, 38];
const DEFAULT_BOT = [58, 40, 86];

/** Removes the Google Fonts links (privacy: the scene makes no third-party requests). */
export function stripFontLinks(html: string): string {
  return html.replace(/<link\b[^>]*fonts\.(?:googleapis|gstatic)\.com[^>]*>\s*/g, "");
}

/** Hellen's standalone page → embeddable scene (null if it is not one of her player pages). */
export function sceneFromPage(html: string): string | null {
  if (!VOICE_LINE.test(html)) return null;
  let out = html.replace(VOICE_LINE, SCENE_CLOCK);
  // Her audio tags point to the package files; the scene must not load anything.
  out = out.replace(/(<audio\b[^>]*?)\s+src=(["'])[^"']*\2/gi, "$1");
  out = /<head[^>]*>/i.test(out) ? out.replace(/<head[^>]*>/i, (h) => h + SCENE_STYLE) : SCENE_STYLE + out;
  return stripFontLinks(out);
}

// ---------- a small parser for the JS literals in her pages (no eval)

/** The source of a `const NAME=` array or object literal, bracket-matched (strings respected). */
export function literalSource(html: string, name: string): string | null {
  const m = new RegExp(`const\\s+${name}\\s*=\\s*([\\[{])`).exec(html);
  if (!m) return null;
  const start = m.index + m[0].length - 1;
  let depth = 0;
  let quote: string | null = null;
  for (let i = start; i < html.length; i++) {
    const c = html[i]!;
    if (quote) {
      if (c === "\\") i++;
      else if (c === quote) quote = null;
      continue;
    }
    if (c === '"' || c === "'" || c === "`") quote = c;
    else if (c === "[" || c === "{") depth++;
    else if (c === "]" || c === "}") {
      depth--;
      if (depth === 0) return html.slice(start, i + 1);
    }
  }
  return null;
}

/** A JS literal (unquoted keys, single or double quotes, trailing commas) → value, via JSON. */
export function parseLiteral(src: string): unknown {
  let out = "";
  for (let i = 0; i < src.length; i++) {
    const c = src[i]!;
    if (c === '"' || c === "'") {
      // Re-emit the string with double quotes.
      let s = "";
      for (i++; i < src.length && src[i] !== c; i++) {
        if (src[i] === "\\") {
          const n = src[++i]!;
          s += n === "'" ? "'" : n === '"' ? '\\"' : `\\${n}`;
        } else if (src[i] === '"') s += '\\"';
        else s += src[i];
      }
      out += `"${s}"`;
      continue;
    }
    if (/[A-Za-z_$]/.test(c) && !/[\d.]$/.test(out)) {
      let id = c;
      while (i + 1 < src.length && /[\w$]/.test(src[i + 1]!)) id += src[++i];
      const rest = src.slice(i + 1).match(/^\s*:/);
      if (rest) out += `"${id}"`;
      else if (id === "true" || id === "false" || id === "null") out += id;
      else throw new Error(`valor no admitido: ${id}`);
      continue;
    }
    out += c;
  }
  return JSON.parse(out.replace(/,(\s*[\]}])/g, "$1"));
}

const num = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v) && v >= 0;
const str = (v: unknown): v is string => typeof v === "string";

/** Player data from her page, or the reason it cannot be read. */
export function playerFromPage(html: string): { ok: true; player: Omit<PackagePlayer, "music"> } | { ok: false; error: string } {
  const scSrc = literalSource(html, "SC");
  const endM = /const\s+END\s*=\s*([\d.]+)/.exec(html);
  if (!scSrc || !endM) return { ok: false, error: "El index.html no tiene los capítulos (SC) o la duración (END) de la meditación." };
  let sc: unknown;
  try {
    sc = parseLiteral(scSrc);
  } catch {
    return { ok: false, error: "No se pudieron leer los capítulos (SC) del index.html." };
  }
  const end = Number(endM[1]);
  if (!Array.isArray(sc) || !sc.length || !num(end) || end <= 0) return { ok: false, error: "Los capítulos (SC) o la duración (END) del index.html no son válidos." };
  const ch: [number, string][] = [];
  const ln: [number, string][] = [];
  for (const s of sc as { t?: unknown; n?: unknown; l?: unknown }[]) {
    if (!num(s?.t) || !str(s?.n)) return { ok: false, error: "Un capítulo (SC) no tiene inicio o nombre." };
    ch.push([s.t, s.n]);
    for (const l of Array.isArray(s.l) ? s.l : []) {
      if (Array.isArray(l) && num(l[0]) && str(l[1])) ln.push([l[0], l[1]]);
    }
  }
  ln.sort((x, y) => x[0] - y[0]);
  const env = /const\s+ENV\s*=\s*["']([01]+)["']/.exec(html)?.[1];
  const title = (/<title>([^<]*)<\/title>/i.exec(html)?.[1] ?? "").trim();
  const accent = /--sage\s*:\s*(#[0-9a-f]{6})\b/i.exec(html)?.[1] ?? /--ember\s*:\s*(#[0-9a-f]{6})\b/i.exec(html)?.[1] ?? DEFAULT_ACCENT;
  const rgb = (v: string | undefined, fallback: number[]) => (v ? [1, 3, 5].map((i) => parseInt(v.slice(i, i + 2), 16)) : fallback);
  const top = rgb(/--night\s*:\s*(#[0-9a-f]{6})\b/i.exec(html)?.[1], DEFAULT_TOP);
  const bot = rgb(/--mist\s*:\s*(#[0-9a-f]{6})\b/i.exec(html)?.[1], DEFAULT_BOT);
  return { ok: true, player: { title: decodeEntities(title), a: accent.toLowerCase(), top, bot, end, ch, ln, ...(env ? { env } : {}) } };
}

const decodeEntities = (s: string) => s.replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'");

// ---------- the zip

const base = (name: string) => name.split("/").pop() ?? name;
const skip = (name: string) => name.startsWith("__MACOSX/") || base(name).startsWith(".");
/** MP4/M4A files start with an "ftyp" box. */
const isMp4 = (b: Buffer) => b.length > 12 && b.subarray(4, 8).toString("latin1") === "ftyp";

/** The `src` of `<audio id="...">` in her page. */
function audioSrc(html: string, id: string): string | null {
  for (const tag of html.match(/<audio\b[^>]*>/gi) ?? []) {
    if (new RegExp(`\\bid=(["'])${id}\\1`).test(tag)) return /\bsrc=(["'])([^"']+)\1/.exec(tag)?.[2] ?? null;
  }
  return null;
}

/** Finds a file by the name the page uses, else by its usual name (voz*.mp4 / musica*.mp4). */
function pick(files: ZipEntry[], wanted: string | null, fallback: RegExp): ZipEntry | undefined {
  if (wanted) {
    const w = base(wanted).toLowerCase();
    const hit = files.find((f) => base(f.name).toLowerCase() === w);
    if (hit) return hit;
  }
  const all = files.filter((f) => fallback.test(base(f.name).toLowerCase()));
  return all.length === 1 ? all[0] : undefined;
}

export function unpackPackage(zip: Buffer): UnpackResult {
  let entries: ZipEntry[];
  try {
    entries = listZip(zip).filter((e) => !skip(e.name));
  } catch (e) {
    return { ok: false, error: `El archivo no es un .zip que podamos abrir (${e instanceof Error ? e.message : "dañado"}).` };
  }
  const pages = entries.filter((e) => /\.html?$/i.test(e.name));
  const page = pages.find((e) => base(e.name).toLowerCase() === "index.html") ?? (pages.length === 1 ? pages[0] : undefined);
  if (!page) return { ok: false, error: "El .zip no tiene el index.html de la meditación." };

  try {
    const html = page.read().toString("utf8");
    const data = playerFromPage(html);
    if (!data.ok) return data;
    const scene = sceneFromPage(html);
    if (!scene) return { ok: false, error: "El index.html no es una página de meditación de Hellen (no encontramos su reproductor)." };

    const voiceEntry = pick(entries, audioSrc(html, "voice"), /^voz.*\.(mp4|m4a)$/);
    if (!voiceEntry) return { ok: false, error: "El .zip no tiene la voz (voz.mp4)." };
    const voice = voiceEntry.read();
    if (!isMp4(voice)) return { ok: false, error: `${base(voiceEntry.name)} no parece un archivo .mp4.` };

    const musicEntry = pick(entries, audioSrc(html, "music"), /^musica.*\.(mp4|m4a)$/);
    let music: { name: string; body: Buffer } | null = null;
    if (musicEntry) {
      const body = musicEntry.read();
      if (!isMp4(body)) return { ok: false, error: `${base(musicEntry.name)} no parece un archivo .mp4.` };
      music = { name: base(musicEntry.name), body };
    }
    return { ok: true, player: { ...data.player, music: Boolean(music) }, voice: { name: base(voiceEntry.name), body: voice }, music, scene };
  } catch (e) {
    return { ok: false, error: `No se pudo leer el .zip (${e instanceof Error ? e.message : "error"}).` };
  }
}
