import { BACKGROUND_SOUNDS } from "@/content/meditations";

/** Calm sounds (the energising tracks stay for the breathing player). New sounds appear on their own. */
export const CALM_SOUNDS = BACKGROUND_SOUNDS.filter((s) => !s.energia).map((s) => ({
  id: s.id,
  name: s.n,
  kind: (s.file.endsWith(".mp4") ? "nature" : "music") as "nature" | "music",
}));
