/** Presentation helpers for the members' catalogue (pure). */
import type { Meditation } from "../../content/meditations.ts";
import { slugify } from "../../content/slug.ts";

export const skyOf = (m: Pick<Meditation, "top" | "bot" | "a">) => ({
  background: `linear-gradient(160deg, rgb(${m.top.join(",")}), rgb(${m.bot.join(",")}))`,
  color: m.a,
});

export const groupSlug = (title: string) => slugify(title);

export const minutesLabel = (seconds: number) => `${Math.max(1, Math.round(seconds / 60))} min`;

export const percent = (position: number, seconds: number) => (seconds > 0 ? Math.min(100, Math.round((position / seconds) * 100)) : 0);
