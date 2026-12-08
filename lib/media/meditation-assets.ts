/**
 * Meditation audio: which files exist and who may hear them (pure, unit-tested).
 * Storage layout: lib/media/keys.ts.
 */
import type { BreathingAsset, ViewerAccess } from "./breathing-assets.ts";
import { soundKey } from "./keys.ts";

export interface MeditationMediaIndex {
  /** Meditation id → voice storage key. */
  voices: Record<string, string>;
  /** Background sound id → file name. */
  sounds: Record<string, string>;
  /** Meditation id → own music storage key. */
  music: Record<string, string>;
  /** Free samples, open to everyone (one per space, content/spaces.ts). */
  giftMeditations: readonly string[];
  /** Suggested backgrounds of the free samples (also open to everyone). */
  giftSounds: readonly string[];
}

export { soundKey };

export function resolveMeditationAsset(segments: string[], index: MeditationMediaIndex): BreathingAsset | null {
  const [kind, id, ...rest] = segments;
  if (rest.length || !id) return null;
  if (kind === "voz") {
    const key = Object.hasOwn(index.voices, id) ? index.voices[id] : undefined;
    if (!key) return null;
    return { key, requires: index.giftMeditations.includes(id) ? "gift" : "plan" };
  }
  if (kind === "musica") {
    const key = Object.hasOwn(index.music, id) ? index.music[id] : undefined;
    if (!key) return null;
    return { key, requires: index.giftMeditations.includes(id) ? "gift" : "plan" };
  }
  if (kind === "fondo") {
    const file = Object.hasOwn(index.sounds, id) ? index.sounds[id] : undefined;
    if (!file) return null;
    return { key: soundKey(file), requires: index.giftSounds.includes(id) ? "gift" : "plan" };
  }
  return null;
}

export type { ViewerAccess };
