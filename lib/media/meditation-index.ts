import { BACKGROUND_SOUNDS, MEDITATIONS } from "@/content/meditations";
import { FREE_MEDITATIONS } from "@/content/spaces";
import { meditationKey } from "./keys";
import type { MeditationMediaIndex } from "./meditation-assets";

export const MEDITATION_MEDIA: MeditationMediaIndex = {
  voices: Object.fromEntries(Object.values(MEDITATIONS).map((m) => [m.id, meditationKey(m, "voz")])),
  sounds: Object.fromEntries(BACKGROUND_SOUNDS.map((s) => [s.id, s.file])),
  // Every meditation ships with its own synced music (2026-12-08).
  music: Object.fromEntries(Object.values(MEDITATIONS).map((m) => [m.id, meditationKey(m, "musica")])),
  giftMeditations: FREE_MEDITATIONS,
  giftSounds: FREE_MEDITATIONS.flatMap((id) => (MEDITATIONS[id]?.sug ? [MEDITATIONS[id]!.sug!] : [])),
};
