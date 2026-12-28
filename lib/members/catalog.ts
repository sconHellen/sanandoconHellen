/**
 * Members' catalogue in the database (brief §10.1: meditations table) and listening progress
 * kept on the server, so "Retomar donde lo dejaste" works on any device.
 * The source of truth for the content stays content/meditations.json; the table mirrors it.
 */
import { and, desc, eq, isNull, sql } from "drizzle-orm";
import * as schema from "../../db/schema.ts";
import type { Db } from "../../db/types.ts";

const { meditations, playbackProgress } = schema;

export interface CatalogSource {
  id: string;
  title: string;
  group: string;
  seconds: number;
  description: string;
  order: number;
}

let synced = false;

/** Mirrors the content file into the meditations table once per server instance (idempotent). */
export async function ensureCatalog(db: Db, items: CatalogSource[]): Promise<void> {
  if (synced) return;
  for (const m of items) {
    const values = {
      slug: m.id,
      title: m.title,
      group: m.group,
      durationSeconds: Math.round(m.seconds),
      description: m.description,
      // What is free is chosen in the panel (catalog_settings, lib/catalog/free-access.ts), not here.
      availability: "locked" as const,
      minTier: "basic" as const,
      sortOrder: m.order,
    };
    await db.insert(meditations).values(values).onConflictDoUpdate({ target: meditations.slug, set: values });
  }
  synced = true;
}

/** For tests: forget that the catalogue was synced. */
export function resetCatalogSync() {
  synced = false;
}

export interface Progress {
  position: number;
  completed: boolean;
  updatedAt: Date;
}

/** Progress per meditation id for one person. */
export async function progressFor(db: Db, userId: string): Promise<Map<string, Progress>> {
  const rows = await db
    .select({ slug: meditations.slug, position: playbackProgress.positionSeconds, completedAt: playbackProgress.completedAt, updatedAt: playbackProgress.updatedAt })
    .from(playbackProgress)
    .innerJoin(meditations, eq(meditations.id, playbackProgress.meditationId))
    .where(eq(playbackProgress.userId, userId));
  return new Map(rows.map((r) => [r.slug, { position: r.position, completed: r.completedAt !== null, updatedAt: r.updatedAt }]));
}

/** The most recent meditation left halfway (not finished), if any. */
export async function resumeCandidate(db: Db, userId: string): Promise<{ id: string; position: number; seconds: number } | null> {
  const [row] = await db
    .select({ slug: meditations.slug, position: playbackProgress.positionSeconds, seconds: meditations.durationSeconds })
    .from(playbackProgress)
    .innerJoin(meditations, eq(meditations.id, playbackProgress.meditationId))
    .where(and(eq(playbackProgress.userId, userId), isNull(playbackProgress.completedAt), sql`${playbackProgress.positionSeconds} >= 15`))
    .orderBy(desc(playbackProgress.updatedAt))
    .limit(1);
  return row ? { id: row.slug, position: row.position, seconds: row.seconds ?? 0 } : null;
}

/**
 * Saves where the person is. Reaching 95% (or an explicit "completed") marks it finished; a
 * finished meditation keeps its completion date even if it is started again.
 */
export async function saveProgress(db: Db, userId: string, meditationId: string, position: number, completed: boolean, now: Date): Promise<boolean> {
  const [m] = await db.select({ id: meditations.id, seconds: meditations.durationSeconds }).from(meditations).where(eq(meditations.slug, meditationId)).limit(1);
  if (!m) return false;
  const total = m.seconds ?? 0;
  const pos = Math.max(0, Math.min(Math.round(position), total || Math.round(position)));
  const done = completed || (total > 0 && pos >= total * 0.95);
  await db
    .insert(playbackProgress)
    .values({ userId, meditationId: m.id, positionSeconds: done ? 0 : pos, completedAt: done ? now : null, updatedAt: now })
    .onConflictDoUpdate({
      target: [playbackProgress.userId, playbackProgress.meditationId],
      set: {
        positionSeconds: done ? 0 : pos,
        completedAt: done ? now : sql`${playbackProgress.completedAt}`,
        updatedAt: now,
      },
    });
  return true;
}
