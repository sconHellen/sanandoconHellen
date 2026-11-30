/** "Respiración 4 · 7 · 8" → "respiracion-4-7-8" (readable URLs, no accents). */
export const slugify = (s: string) =>
  s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
