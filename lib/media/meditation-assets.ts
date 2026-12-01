/**
 * Meditation audio: which files exist and who may hear them (pure, unit-tested).
 * Voices: meditaciones/voz/<file>. Background sounds: .mp3 music is shared with the breathing
 * player (respiraciones/fondos/), .mp4 ambiences live in meditaciones/fondos/.
 */
import type { BreathingAsset, ViewerAccess } from "./breathing-assets.ts";

export interface MeditationMediaIndex {
  /** Meditation id → voice file name. */
  voices: Record<string, string>;
  /** Background sound id → file name. */
  sounds: Record<string, string>;
  /** Meditation id → own music file (only meditations that ship with their own track). */
  music: Record<string, string>;
  giftMeditation: string;
  /** Suggested background of the gift meditation (also free with the gift). */
  giftSound: string;
}

export function soundKey(file: string): string {
  return file.endsWith(".mp3") ? `respiraciones/fondos/${file}` : `meditaciones/fondos/${file}`;
}

export function resolveMeditationAsset(segments: string[], index: MeditationMediaIndex): BreathingAsset | null {
  const [kind, id, ...rest] = segments;
  if (rest.length || !id) return null;
  if (kind === "voz") {
    const file = Object.hasOwn(index.voices, id) ? index.voices[id] : undefined;
    if (!file) return null;
    return { key: `meditaciones/voz/${file}`, requires: id === index.giftMeditation ? "gift" : "plan" };
  }
  if (kind === "musica") {
    const file = Object.hasOwn(index.music, id) ? index.music[id] : undefined;
    if (!file) return null;
    return { key: `meditaciones/musica/${file}`, requires: id === index.giftMeditation ? "gift" : "plan" };
  }
  if (kind === "fondo") {
    const file = Object.hasOwn(index.sounds, id) ? index.sounds[id] : undefined;
    if (!file) return null;
    return { key: soundKey(file), requires: id === index.giftSound ? "gift" : "plan" };
  }
  return null;
}

export type { ViewerAccess };
