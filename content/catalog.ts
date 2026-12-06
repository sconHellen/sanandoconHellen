/**
 * Landing catalogue of meditations, derived from content/meditations.json so titles,
 * groups and lengths always match Hellen's players. Breathing techniques live in
 * content/breathing.ts.
 */
import { MEDITATIONS, MEDITATION_GROUP_LIST, minutesOf } from "./meditations";
import { FREE_MEDITATIONS } from "./spaces";

export type Availability = "free" | "locked" | "soon";

export interface CatalogItem {
  slug: string;
  title: string;
  availability: Availability;
  /** Length in minutes. */
  minutes: number;
  /** Purpose line. */
  purpose: string;
}

export interface CatalogGroup {
  slug: string;
  title: string;
  subtitle: string;
  items: CatalogItem[];
}

const slugify = (s: string) =>
  s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

export const MEDITATION_GROUPS: CatalogGroup[] = MEDITATION_GROUP_LIST.map((g) => ({
  slug: slugify(g.title),
  title: g.title,
  subtitle: g.sub,
  items: g.items.map((id): CatalogItem => {
    const m = MEDITATIONS[id];
    if (m) {
      return { slug: id, title: m.n, availability: FREE_MEDITATIONS.includes(id) ? "free" : "locked", minutes: minutesOf(m), purpose: m.p };
    }
    const p = g.pending.find((x) => x.id === id)!;
    return { slug: id, title: p.n, availability: "soon", minutes: p.min, purpose: p.p };
  }),
}));
