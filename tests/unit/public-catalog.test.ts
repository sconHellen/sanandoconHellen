import { test } from "node:test";
import assert from "node:assert/strict";
import { BREATHINGS } from "../../content/breathing.ts";
import { slugify } from "../../content/slug.ts";

// Meditation URLs are checked in the browser tests (their data module imports JSON).
test("readable, unique URLs", () => {
  assert.equal(slugify("Respiración 4 · 7 · 8"), "respiracion-4-7-8");
  assert.equal(slugify("Gratitud antes de abrir los ojos"), "gratitud-antes-de-abrir-los-ojos");
  assert.equal(slugify("¿Qué? Sí: ñandú"), "que-si-nandu");
  const slugs = BREATHINGS.map((b) => slugify(b.n));
  assert.equal(new Set(slugs).size, slugs.length, "no duplicates");
  for (const s of slugs) assert.match(s, /^[a-z0-9]+(-[a-z0-9]+)*$/);
});
