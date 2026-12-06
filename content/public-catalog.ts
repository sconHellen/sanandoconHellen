/**
 * Public, indexable catalogue pages (/meditaciones, /respiraciones). Readable URLs are
 * derived from the titles; the internal ids stay the same everywhere else.
 */
import { BREATHINGS, FREE_BREATHING_ID, type Breathing } from "./breathing.ts";
import { MEDITATION_GROUPS, type CatalogGroup, type CatalogItem } from "./catalog.ts";
import { MEDITATIONS, type Meditation } from "./meditations.ts";

export const slugify = (s: string) =>
  s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

/** Text without the <em> marks used in Hellen's data. */
export const plain = (s: string) => s.replace(/<[^>]*>/g, "");

export interface PublicMeditation {
  slug: string;
  item: CatalogItem;
  group: CatalogGroup;
  data: Meditation | undefined;
}

export const PUBLIC_MEDITATIONS: PublicMeditation[] = MEDITATION_GROUPS.flatMap((group) =>
  group.items.map((item) => ({ slug: slugify(item.title), item, group, data: MEDITATIONS[item.slug] })),
);

export interface PublicBreathing {
  slug: string;
  data: Breathing;
  free: boolean;
}

export const PUBLIC_BREATHINGS: PublicBreathing[] = BREATHINGS.map((b) => ({ slug: slugify(b.n), data: b, free: b.id === FREE_BREATHING_ID }));

export const meditationBySlug = (slug: string) => PUBLIC_MEDITATIONS.find((m) => m.slug === slug) ?? null;
export const breathingBySlug = (slug: string) => PUBLIC_BREATHINGS.find((b) => b.slug === slug) ?? null;
export const meditationPath = (id: string) => {
  const m = PUBLIC_MEDITATIONS.find((x) => x.item.slug === id);
  return m ? `/meditaciones/${m.slug}` : "/meditaciones";
};
export const breathingPath = (id: string) => {
  const b = PUBLIC_BREATHINGS.find((x) => x.data.id === id);
  return b ? `/respiraciones/${b.slug}` : "/respiraciones";
};
