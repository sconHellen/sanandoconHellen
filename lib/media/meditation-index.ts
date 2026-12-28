import { BACKGROUND_SOUNDS, MEDITATIONS } from "@/content/meditations";
import { freeAccess, freeSoundsOf } from "@/lib/catalog/server";
import { meditationKey } from "./keys";
import type { MeditationMediaIndex } from "./meditation-assets";

const BASE = {
  voices: Object.fromEntries(Object.values(MEDITATIONS).map((m) => [m.id, meditationKey(m, "voz")])),
  sounds: Object.fromEntries(BACKGROUND_SOUNDS.map((s) => [s.id, s.file])),
  // Every meditation ships with its own synced music (2026-12-08).
  music: Object.fromEntries(Object.values(MEDITATIONS).map((m) => [m.id, meditationKey(m, "musica")])),
};

/** Where each meditation's audio lives, and what is open to everyone today (Admin › Gratis). */
export async function meditationMedia(): Promise<MeditationMediaIndex> {
  const { free } = await freeAccess();
  return { ...BASE, giftMeditations: free, giftSounds: freeSoundsOf(free) };
}
