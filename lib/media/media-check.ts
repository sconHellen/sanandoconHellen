/**
 * Which audio files the site needs in storage, and which of those a local file is
 * (pure, unit-tested; used by `npm run media:revisar`).
 */

import { CLOSE_KEY, introKey, meditationKey, soundKey, WORDS_KEY } from "./keys.ts";

export interface CatalogueData {
  meditations: { id: string; n: string; group: string; file: string }[];
  /** Meditation background sounds (.mp3 shared with breathing, .mp4 ambiences). */
  sounds: { id: string; n: string; file: string }[];
  /** Breathing songs. */
  songs: { id: string; n: string; file: string }[];
  breathings: { id: string; n: string }[];
}

export interface ExpectedKey {
  key: string;
  group: string;
  label: string;
}

export const AUDIO_EXT = /\.(mp3|mp4|m4a|aac|wav|ogg)$/i;

const songKey = soundKey;

/** Every object the site serves (personalised meditations are per order and not listed). */
export function expectedKeys(d: CatalogueData): ExpectedKey[] {
  const out = new Map<string, ExpectedKey>();
  const add = (key: string, group: string, label: string) => out.has(key) || out.set(key, { key, group, label });
  for (const m of d.meditations) add(meditationKey(m, "voz"), "Voces de meditaciones", m.n);
  for (const m of d.meditations) add(meditationKey(m, "musica"), "Música original de meditaciones", m.n);
  for (const s of d.songs) add(songKey(s.file), "Canciones y ambientes", s.n);
  for (const s of d.sounds) add(songKey(s.file), "Canciones y ambientes", s.n);
  for (const b of d.breathings) add(introKey(b.id), "Respiraciones (explicaciones)", b.n);
  add(WORDS_KEY, "Respiraciones (voz y cierre)", "Palabras de la guía");
  add(CLOSE_KEY, "Respiraciones (voz y cierre)", "Cierre");
  return [...out.values()];
}

/** Lower case, no accents, words separated by single spaces ("Sanando_a_mamá (1)" → "sanando a mama 1"). */
export function normalizeName(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/\.[a-z0-9]{2,4}$/, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

export type Match =
  /** The file is (a copy of) these objects: compare content. */
  | { kind: "copy"; keys: string[]; label: string }
  /** The file is the source these objects are cut from: check they exist. */
  | { kind: "source"; keys: string[]; label: string }
  | { kind: "unknown"; reason: string };

/**
 * What a local audio file is. `path` is its path inside the folder or zip, with the zip's own
 * name first ("Conectar con lo divino.zip/voz.mp4"), so package files can be recognised.
 */
export function matchFile(path: string, d: CatalogueData): Match {
  const parts = path.split(/[\\/]/).filter(Boolean);
  const base = parts.at(-1)!;
  const lower = base.toLowerCase();
  const keys = expectedKeys(d);

  if (lower === "intros-v5.mp3") {
    return { kind: "source", keys: keys.filter((k) => k.key.startsWith("respiraciones/intros/") || k.key === CLOSE_KEY).map((k) => k.key), label: "Fuente de las 22 explicaciones y el cierre" };
  }
  if (lower === "palabras-v3.mp3") return { kind: "copy", keys: [WORDS_KEY], label: "Palabras de la guía" };

  // Same name as in storage (songs, ambiences, intros), or the voice file name of the design.
  const design = d.meditations.find((x) => x.file.toLowerCase() === lower);
  if (design) return { kind: "copy", keys: [meditationKey(design, "voz")], label: `${design.n} · voz` };
  const byName = keys.filter((k) => !k.key.startsWith("meditaciones/") && k.key.split("/").at(-1)!.toLowerCase() === lower);
  if (byName.length) return { kind: "copy", keys: byName.map((k) => k.key), label: byName[0]!.label };

  // Hellen's packages: <meditation title>/voz.mp4 and musica.mp4.
  if (lower === "voz.mp4" || lower === "musica.mp4") {
    const m = meditationFromFolders(parts.slice(0, -1), d);
    if (!m) return { kind: "unknown", reason: `paquete sin identificar (${parts.slice(0, -1).join("/") || "sin carpeta"})` };
    if (lower === "voz.mp4") return { kind: "copy", keys: [meditationKey(m, "voz")], label: `${m.n} · voz` };
    return { kind: "copy", keys: [meditationKey(m, "musica")], label: `${m.n} · música` };
  }

  // A voice named after its meditation ("Miedo al futuro.mp4").
  const stem = normalizeName(base);
  const m = d.meditations.find((x) => normalizeName(x.n) === stem || x.id === stem);
  if (m) return { kind: "copy", keys: [meditationKey(m, "voz")], label: `${m.n} · voz` };
  const s = [...d.songs, ...d.sounds].find((x) => normalizeName(x.n) === stem);
  if (s) return { kind: "copy", keys: [songKey(s.file)], label: s.n };

  return { kind: "unknown", reason: "el nombre no coincide con ningún audio del sitio" };
}

/** The meditation a package folder belongs to (its zip or folder name is the title or the id). */
function meditationFromFolders(folders: string[], d: CatalogueData) {
  for (const f of [...folders].reverse()) {
    const name = normalizeName(f.replace(/\.(zip|rar)$/i, "")).replace(/\b(part|parte) ?\d+\b/g, "").trim();
    const m = d.meditations.find((x) => normalizeName(x.n) === name || x.id === name);
    if (m) return m;
  }
  return null;
}
