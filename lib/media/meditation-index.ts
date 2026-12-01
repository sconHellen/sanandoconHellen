import { BACKGROUND_SOUNDS, GIFT_MEDITATION_ID, MEDITATIONS } from "@/content/meditations";
import type { MeditationMediaIndex } from "./meditation-assets";

export const MEDITATION_MEDIA: MeditationMediaIndex = {
  voices: Object.fromEntries(Object.values(MEDITATIONS).map((m) => [m.id, m.file])),
  sounds: Object.fromEntries(BACKGROUND_SOUNDS.map((s) => [s.id, s.file])),
  music: Object.fromEntries(Object.values(MEDITATIONS).flatMap((m) => (m.music ? [[m.id, m.music]] : []))),
  giftMeditation: GIFT_MEDITATION_ID,
  giftSound: MEDITATIONS[GIFT_MEDITATION_ID]!.sug ?? "",
};
