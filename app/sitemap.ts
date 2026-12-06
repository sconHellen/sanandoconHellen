import type { MetadataRoute } from "next";
import { PUBLIC_BREATHINGS, PUBLIC_MEDITATIONS } from "@/content/public-catalog";
import { SITE_URL } from "@/lib/site";

// Only public, indexable pages. Legal pages join once their final texts are published.
export default function sitemap(): MetadataRoute.Sitemap {
  return [
    { url: `${SITE_URL}/`, changeFrequency: "weekly", priority: 1 },
    { url: `${SITE_URL}/meditaciones`, changeFrequency: "weekly", priority: 0.8 },
    ...PUBLIC_MEDITATIONS.map((m) => ({ url: `${SITE_URL}/meditaciones/${m.slug}`, changeFrequency: "monthly" as const, priority: 0.7 })),
    { url: `${SITE_URL}/respiraciones`, changeFrequency: "monthly", priority: 0.8 },
    ...PUBLIC_BREATHINGS.map((b) => ({ url: `${SITE_URL}/respiraciones/${b.slug}`, changeFrequency: "monthly" as const, priority: 0.6 })),
  ];
}
