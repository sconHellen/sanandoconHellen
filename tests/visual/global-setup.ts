import { rmSync } from "node:fs";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import { sql } from "drizzle-orm";
import postgres from "postgres";
import { OUTBOX } from "./db.ts";

/** Fresh schema and empty outbox for the members tests (only when TEST_DATABASE_URL is set). */
export default async function globalSetup() {
  rmSync(OUTBOX, { recursive: true, force: true });
  const url = process.env.TEST_DATABASE_URL;
  if (!url) return;
  const client = postgres(url, { max: 1, onnotice: () => undefined });
  const db = drizzle(client);
  await db.execute(sql`drop schema if exists public cascade; drop schema if exists drizzle cascade; create schema public`);
  await migrate(db, { migrationsFolder: "db/migrations" });
  await client.end();
}
