import "server-only";
import { getDb } from "@/db/client";
import { FREE_MEDITATIONS } from "@/content/spaces";
import { MEDITATION_GROUP_LIST, MEDITATIONS, descriptionOf } from "@/content/meditations";
import { ensureCatalog, type CatalogSource } from "./catalog";

/** The 19 meditations in display order, as the members' catalogue mirrors them. */
export const CATALOG_SOURCE: CatalogSource[] = MEDITATION_GROUP_LIST.flatMap((g) => g.items)
  .map((id) => MEDITATIONS[id])
  .filter((m): m is NonNullable<typeof m> => Boolean(m))
  .map((m, i) => ({ id: m.id, title: m.n, group: m.group, seconds: m.end, description: descriptionOf(m), free: FREE_MEDITATIONS.includes(m.id), order: i }));

export async function syncedDb() {
  const db = getDb();
  await ensureCatalog(db, CATALOG_SOURCE);
  return db;
}
