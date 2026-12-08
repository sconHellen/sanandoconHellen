/**
 * Guided meditations, ported from Hellen's exported players (design/meditaciones).
 * Data lives in meditations.json (generated from the design HTML; do not edit by hand).
 */
import data from "./meditations.json";

export interface Meditation {
  id: string;
  /** Title. */
  n: string;
  /** Group title. */
  group: string;
  /** Purpose (short line). */
  p: string;
  /** Description ("" while Hellen's text is pending: the purpose line is shown instead). */
  d: string;
  /** Length in seconds. */
  end: number;
  /** Voice file name in Hellen's design (storage key: lib/media/keys.ts). */
  file: string;
  /** Animated scene (design/meditaciones/<group>/escenas/). */
  scene: string;
  /** Suggested background sound id (meditations that ship with their own music have none). */
  sug?: string;
  /** Set for meditations whose classic player starts with their own music (every meditation has it in the space player). */
  music?: string;
  /** Voice envelope for ducking the music: one char per half second, "1" = voice speaking. */
  env?: string;
  /** Accent colour and sky gradient. */
  a: string;
  top: number[];
  bot: number[];
  energia: number;
  /** Chapters: [start seconds, title]. */
  ch: [number, string][];
  /** Spoken lines: [start seconds, text with <em> emphasis only]. */
  ln: [number, string][];
  /** "Lo que te puede regalar". */
  ben: string[];
  /** "Un dato curioso". */
  dato: string;
}

export interface PendingMeditation {
  id: string;
  n: string;
  min: number;
  p: string;
}

export interface MeditationGroup {
  title: string;
  sub: string;
  color: string;
  /** Meditation ids in display order (available ones and pending ones). */
  items: string[];
  pending: PendingMeditation[];
}

export interface BackgroundSound {
  id: string;
  n: string;
  /** File name; .mp3 (music) or .mp4 (audio-only AAC ambience). */
  file: string;
  energia?: number;
}

export const MEDITATION_GROUP_LIST = data.groups as MeditationGroup[];
export const MEDITATIONS = data.meditations as unknown as Record<string, Meditation>;
export const BACKGROUND_SOUNDS = data.sounds as BackgroundSound[];

/** The gift meditation (also listed in the landing's gift section). */
export const GIFT_MEDITATION_ID = "gratitud";

export const minutesOf = (m: Meditation) => Math.round(m.end / 60);

/** Description to show: Hellen's text, or the purpose line while it is pending. */
export const descriptionOf = (m: Meditation) => m.d || `${m.p}.`;

/** Halo of each group's orb in the "Espacio para meditar" design (Hellen, 2026-12-08). */
export const GROUP_GLOW: Record<string, string> = {
  "Entrar en calma": "rgba(120,210,190,.35)",
  Sanar: "rgba(240,150,120,.32)",
  Manifestar: "rgba(150,130,255,.35)",
  "Espacio divino": "rgba(255,214,150,.38)",
  "Mañanas cortas": "rgba(250,190,100,.32)",
  Noches: "rgba(170,160,230,.35)",
};
