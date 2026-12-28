import "server-only";
import { getDb } from "@/db/client";
import { MEDITATIONS } from "@/content/meditations";
import { DEFAULT_FREE_ACCESS, readFreeAccess, saveFreeAccess, type FreeAccess } from "./free-access";

/** Every meditation id in the catalogue. */
export const MEDITATION_IDS: readonly string[] = Object.keys(MEDITATIONS);

/**
 * Free meditations and the landing's trial, as chosen in the panel. Read on every request (one
 * row by primary key) so a change shows at once everywhere; the defaults if the database fails.
 */
export async function freeAccess(): Promise<FreeAccess> {
  try {
    return await readFreeAccess(getDb(), MEDITATION_IDS);
  } catch (e) {
    console.error(`[catalog] free access read failed: ${e instanceof Error ? e.message : e}`);
    return DEFAULT_FREE_ACCESS;
  }
}

export function updateFreeAccess(actor: string, free: readonly string[], trial: string) {
  return saveFreeAccess(getDb(), actor, free, trial, MEDITATION_IDS, new Date());
}

/** Free sounds: the suggested music of each free meditation. */
export const freeSoundsOf = (free: readonly string[]) => free.flatMap((id) => (MEDITATIONS[id]?.sug ? [MEDITATIONS[id]!.sug!] : []));
