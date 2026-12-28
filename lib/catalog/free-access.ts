/**
 * Free meditations, chosen by Hellen and Keyron in the panel (owners, 2026-12-28). Anyone can
 * hear a free one without email or card, with its suggested music; the landing's "Escucha la voz
 * de Hellen" plays the trial one, which must be free. At least one stays free, for the landing.
 */
import { eq } from "drizzle-orm";
import * as schema from "../../db/schema.ts";
import type { Db } from "../../db/types.ts";

const { auditLog, catalogSettings } = schema;

export interface FreeAccess {
  /** Meditation ids open to everyone. */
  free: readonly string[];
  /** The landing's free trial (one of `free`). */
  trial: string;
}

/** Until the panel saves a choice: «Amor propio» (owners, 2026-12-28; before, «Encontrando tu propósito»). */
export const DEFAULT_FREE_ACCESS: FreeAccess = { free: ["amor"], trial: "amor" };

/** Checks a choice from the panel; returns the cleaned choice or the reason it cannot be saved. */
export function validateFreeAccess(free: readonly string[], trial: string, known: readonly string[]): { ok: true; value: FreeAccess } | { ok: false; error: string } {
  const ids = [...new Set(free)].filter((id) => known.includes(id));
  if (ids.length !== new Set(free).size) return { ok: false, error: "Hay una meditación que no existe en el catálogo." };
  if (!ids.length) return { ok: false, error: "Deja al menos una meditación gratis: la portada la usa como prueba." };
  if (!ids.includes(trial)) return { ok: false, error: "La meditación de la portada tiene que estar marcada como gratis." };
  return { ok: true, value: { free: ids, trial } };
}

/** The saved choice, or the defaults while none was saved (or a saved one no longer fits the catalogue). */
export async function readFreeAccess(db: Db, known: readonly string[]): Promise<FreeAccess> {
  const [row] = await db.select().from(catalogSettings).where(eq(catalogSettings.id, 1)).limit(1);
  if (!row) return DEFAULT_FREE_ACCESS;
  const checked = validateFreeAccess(row.freeMeditations, row.trialMeditation, known);
  return checked.ok ? checked.value : DEFAULT_FREE_ACCESS;
}

/** Saves the choice and records who changed what. */
export async function saveFreeAccess(db: Db, actor: string, free: readonly string[], trial: string, known: readonly string[], now: Date): Promise<{ ok: true; value: FreeAccess } | { ok: false; error: string }> {
  const checked = validateFreeAccess(free, trial, known);
  if (!checked.ok) return checked;
  const { value } = checked;
  await db.transaction(async (tx) => {
    const before = await readFreeAccess(tx as unknown as Db, known);
    const values = { id: 1, freeMeditations: [...value.free], trialMeditation: value.trial, updatedBy: actor, updatedAt: now };
    await tx.insert(catalogSettings).values(values).onConflictDoUpdate({ target: catalogSettings.id, set: values });
    await tx.insert(auditLog).values({
      actorUserId: actor,
      action: "admin_free_access_changed",
      subjectType: "catalog",
      subjectId: null,
      metadata: { before: { free: before.free, trial: before.trial }, after: { free: value.free, trial: value.trial } },
    });
  });
  return checked;
}

/** The free meditation of a space (group), shown first; undefined when none is free. */
export const freeOfGroup = (items: readonly string[], free: readonly string[]) => items.find((id) => free.includes(id));
