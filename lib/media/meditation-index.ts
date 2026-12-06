import { BACKGROUND_SOUNDS, MEDITATIONS } from "@/content/meditations";
import { FREE_MEDITATIONS } from "@/content/spaces";
import type { MeditationMediaIndex } from "./meditation-assets";

export const MEDITATION_MEDIA: MeditationMediaIndex = {
  voices: Object.fromEntries(Object.values(MEDITATIONS).map((m) => [m.id, m.file])),
  sounds: Object.fromEntries(BACKGROUND_SOUNDS.map((s) => [s.id, s.file])),
  music: Object.fromEntries(Object.values(MEDITATIONS).flatMap((m) => (m.music ? [[m.id, m.music]] : []))),
  giftMeditations: FREE_MEDITATIONS,
  giftSounds: FREE_MEDITATIONS.flatMap((id) => (MEDITATIONS[id]?.sug ? [MEDITATIONS[id]!.sug!] : [])),
};
