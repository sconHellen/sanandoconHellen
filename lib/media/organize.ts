/**
 * Decides which local file becomes each object in storage (pure, unit-tested; used by
 * `npm run media:prepare`). Works on Hellen's folders as they come: file names may carry a
 * prefix ("meditaciones_sonidos_voz.mp4"), there may be several versions ("voz-v2.mp4") and the
 * same song may be copied in several folders. A voice is chosen only when its length matches the
 * design timings (so lines and scenes stay in sync); anything uncertain is reported, never guessed.
 */
import { meditationKey, soundKey } from "./keys.ts";
import { normalizeName } from "./media-check.ts";

export interface LocalFile {
  /** Path relative to the chosen folder, "/" separated. */
  path: string;
  size: number;
  /** Content hash (any algorithm) to recognise copies of the same file. */
  hash: string;
  /** Seconds, for .mp4 files. */
  duration?: number | null;
}

export interface OrganizeData {
  meditations: { id: string; n: string; group: string; file: string; end: number }[];
  /** Every background file (songs .mp3 and ambiences .mp4). */
  sounds: string[];
}

export interface Plan {
  /** local path → storage key. */
  copies: { from: string; key: string; label: string; note?: string }[];
  intros?: string;
  words?: string;
  doubts: string[];
  missing: string[];
  ignored: { path: string; why: string }[];
}

/** Seconds a voice may differ from the design length and still be chosen on its own. */
export const VOICE_TOLERANCE = 3;
/** With a single candidate, a larger gap is accepted with a warning. */
export const SINGLE_TOLERANCE = 15;

const SKIP_FOLDER = /^(descartad[ao]s?|viej[ao]s?|old|no usar)$/;
const AUDIO = /\.(mp3|mp4|m4a)$/i;

const ver = (s: string | undefined) => (s ? Number(s) : 1);
const designVersion = (file: string) => ver(file.match(/-v(\d+)\.mp4$/i)?.[1]);
const fmt = (s?: number | null) => (s == null ? "?" : `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, "0")}`);

interface Cand {
  f: LocalFile;
  version: number;
}

export function planOrganize(files: LocalFile[], d: OrganizeData): Plan {
  const plan: Plan = { copies: [], doubts: [], missing: [], ignored: [] };
  const voices = new Map<string, Cand[]>();
  const music = new Map<string, Cand[]>();
  const sounds = new Map<string, Cand[]>();
  const intros: LocalFile[] = [];
  const words: LocalFile[] = [];
  const push = (m: Map<string, Cand[]>, k: string, c: Cand) => m.set(k, [...(m.get(k) ?? []), c]);
  const byTitle = (folder: string) => {
    const n = normalizeName(folder);
    return d.meditations.find((m) => normalizeName(m.n) === n || m.id === n);
  };
  const ends = (base: string, name: string) => base === name || base.endsWith(`_${name}`) || base.endsWith(`-${name}`) || base.endsWith(` ${name}`);

  for (const f of files) {
    const parts = f.path.split("/");
    const base = parts.at(-1)!.toLowerCase();
    if (parts.slice(0, -1).some((p) => SKIP_FOLDER.test(normalizeName(p)))) continue;
    if (!AUDIO.test(base)) continue;

    if (ends(base, "intros-v5.mp3")) intros.push(f);
    else if (ends(base, "palabras-v3.mp3")) words.push(f);
    else if (/(intros|palabras)-v\d+\.mp3$/.test(base) || ends(base, "fondo.mp3")) plan.ignored.push({ path: f.path, why: "versión anterior (no se usa)" });
    else {
      const sound = d.sounds.find((s) => ends(base, s.toLowerCase()));
      const role = base.match(/(?:^|[_\- ])(voz|musica)(?:-v(\d+))?\.mp4$/);
      const named = base.match(/(?:^|[_\- ])([a-z0-9]+)(?:-v(\d+))?\.mp4$/);
      if (sound) push(sounds, sound, { f, version: 1 });
      else if (role) {
        const m = parts.slice(0, -1).reverse().map(byTitle).find(Boolean);
        if (!m) plan.ignored.push({ path: f.path, why: "no reconozco la meditación por el nombre de la carpeta" });
        else push(role[1] === "voz" ? voices : music, m.id, { f, version: ver(role[2]) });
      } else if (named && d.meditations.some((m) => m.id === named[1])) push(voices, named[1]!, { f, version: ver(named[2]) });
      else plan.ignored.push({ path: f.path, why: "no sé a qué audio corresponde" });
    }
  }

  /** One file per distinct content (copies in several folders count once). */
  const distinct = (cs: Cand[]) => cs.filter((c, i) => cs.findIndex((x) => x.f.hash === c.f.hash) === i);
  const list = (cs: Cand[]) => cs.map((c) => `${c.f.path} (${fmt(c.f.duration)})`).join(", ");

  const single = (cs: LocalFile[], what: string) => {
    const u = cs.filter((f, i) => cs.findIndex((x) => x.hash === f.hash) === i);
    if (u.length > 1) plan.doubts.push(`${what}: hay ${u.length} archivos distintos con ese nombre: ${u.map((f) => f.path).join(", ")}`);
    return u.length === 1 ? u[0]!.path : undefined;
  };
  plan.intros = single(intros, "intros-v5.mp3");
  plan.words = single(words, "palabras-v3.mp3");
  if (!intros.length) plan.missing.push("intros-v5.mp3 (las 22 explicaciones y el cierre de las respiraciones)");
  if (!words.length) plan.missing.push("palabras-v3.mp3 (la voz de las respiraciones)");

  for (const s of d.sounds) {
    const u = distinct(sounds.get(s) ?? []);
    if (!u.length) plan.missing.push(`fondo ${s}`);
    else if (u.length > 1) plan.doubts.push(`fondo ${s}: hay ${u.length} versiones distintas: ${list(u)}`);
    else plan.copies.push({ from: u[0]!.f.path, key: soundKey(s), label: s });
  }

  for (const m of d.meditations) {
    const label = `${m.n} (${m.group})`;
    const vs = distinct(voices.get(m.id) ?? []);
    let voice: Cand | undefined;
    let note: string | undefined;
    if (!vs.length) plan.missing.push(`${label}: voz`);
    else {
      const gap = (c: Cand) => (c.f.duration == null ? Infinity : Math.abs(c.f.duration - m.end));
      const close = vs.filter((c) => gap(c) <= VOICE_TOLERANCE);
      const same = close.filter((c) => c.version === designVersion(m.file));
      if (close.length === 1) voice = close[0];
      else if (close.length > 1 && same.length === 1) voice = same[0];
      else if (vs.length === 1 && gap(vs[0]!) <= SINGLE_TOLERANCE) {
        voice = vs[0];
        note = `dura ${fmt(vs[0]!.f.duration)} y el diseño ${fmt(m.end)}: revisa que las frases vayan a tiempo`;
      }
      if (voice) plan.copies.push({ from: voice.f.path, key: meditationKey(m, "voz"), label: `${label} · voz`, note });
      else
        plan.doubts.push(
          close.length > 1
            ? `${label}: varias voces duran lo mismo que el diseño (${fmt(m.end)}): ${list(close)}`
            : `${label}: ninguna voz dura lo que el diseño (${fmt(m.end)}): ${list(vs)}`,
        );
    }

    const ms = distinct(music.get(m.id) ?? []);
    if (!ms.length) plan.missing.push(`${label}: música`);
    else if (ms.length === 1) plan.copies.push({ from: ms[0]!.f.path, key: meditationKey(m, "musica"), label: `${label} · música` });
    else if (voice) {
      // Several music versions: the one numbered like the chosen voice, else the closest in length.
      const target = voice.f.duration ?? m.end;
      const sameV = ms.filter((c) => c.version === voice!.version);
      const sorted = [...ms].sort((a, b) => Math.abs((a.f.duration ?? Infinity) - target) - Math.abs((b.f.duration ?? Infinity) - target));
      const g = (c: Cand) => Math.abs((c.f.duration ?? Infinity) - target);
      const pick = sameV.length === 1 ? sameV[0] : g(sorted[1]!) - g(sorted[0]!) > 1 ? sorted[0] : undefined;
      if (pick) plan.copies.push({ from: pick.f.path, key: meditationKey(m, "musica"), label: `${label} · música` });
      else plan.doubts.push(`${label}: varias músicas y no sé cuál va con la voz: ${list(ms)}`);
    } else plan.doubts.push(`${label}: varias músicas (se elige cuando la voz esté clara): ${list(ms)}`);
  }
  return plan;
}
