/**
 * Applies pending SQL migrations from db/migrations with drizzle-orm's migrator.
 *
 * Why not `drizzle-kit migrate`: it can exit without printing the database error
 * (its progress spinner swallows it), which leaves a migration silently unapplied.
 * This script prints the real error and exits with a non-zero code.
 */
import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL is not set.");
  process.exit(1);
}

const sql = postgres(url, { max: 1, onnotice: () => {} });

try {
  const before = await sql`select count(*)::int as n from drizzle.__drizzle_migrations`.catch(() => [{ n: 0 }]);
  await migrate(drizzle(sql), { migrationsFolder: "db/migrations" });
  const after = await sql`select count(*)::int as n from drizzle.__drizzle_migrations`;
  console.log(`Migrations applied: ${before[0]?.n ?? 0} → ${after[0]?.n ?? 0}`);
} catch (error) {
  const e = error as { message?: string; cause?: { message?: string; detail?: string } };
  console.error("Migration failed:", e.cause?.message ?? e.message ?? error);
  if (e.cause?.detail) console.error("Detail:", e.cause.detail);
  process.exitCode = 1;
} finally {
  await sql.end();
}
