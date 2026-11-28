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
  /** Description. */
  d: string;
  /** Length in seconds. */
  end: number;
  /** Voice file name inside meditaciones/voz/. */
  file: string;
  /** Animated scene (design/meditaciones/<group>/escenas/). */
  scene: string;
  /** Suggested background sound id. */
  sug: string;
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
