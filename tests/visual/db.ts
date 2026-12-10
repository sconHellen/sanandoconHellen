/**
 * Test database helpers for the browser tests. Members tests need TEST_DATABASE_URL (the same
 * throwaway PostgreSQL as the integration tests); without it they are skipped.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { BrowserContext } from "@playwright/test";
import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "../../db/schema.ts";
import { acceptLegal, LEGAL_KINDS, signInDevice } from "../../lib/auth/service.ts";
import { generateToken, hashToken } from "../../lib/auth/tokens.ts";

export const TEST_DB = process.env.TEST_DATABASE_URL;
export const OUTBOX = join(process.cwd(), "tests/.outbox-e2e");

let cached: ReturnType<typeof drizzle<typeof schema>> | null = null;
export function testDb() {
  if (!TEST_DB) throw new Error("TEST_DATABASE_URL is not set");
  cached ??= drizzle(postgres(TEST_DB, { max: 2, onnotice: () => undefined }), { schema });
  return cached;
}

const uid = () => Math.random().toString(36).slice(2, 10);

/** A buyer with an active plan (entitlements only; billing is covered by the Hotmart tests). */
export async function createMember(opts: { keys?: string[] } = {}) {
  const db = testDb();
  const email = `e2e-${uid()}@prueba.test`;
  const [user] = await db.insert(schema.users).values({ email, name: "Ana" }).returning({ id: schema.users.id });
  const keys = opts.keys ?? ["catalog", "breathing", "sounds"];
  if (keys.length) await db.insert(schema.entitlements).values(keys.map((key) => ({ userId: user!.id, key })));
  return { id: user!.id, email };
}

/** Signs a member in directly (no email round trip) and puts the cookies in the browser. */
export async function signInContext(context: BrowserContext, baseURL: string, userId: string, acceptTerms = true) {
  const db = testDb();
  const now = new Date();
  const r = await signInDevice(db, { userId, deviceCookie: null, label: "Chrome en Linux", now });
  if (r.kind === "pending_review") throw new Error("unexpected pending review");
  if (acceptTerms) await acceptLegal(db, userId, r.deviceId, [...LEGAL_KINDS], now);
  // The server runs with NODE_ENV=production → "__Host-" cookie names, which need a secure URL
  // here (Chromium still sends them to http://localhost, a secure context).
  const url = baseURL.replace(/^http:/, "https:");
  await context.addCookies([
    { name: "__Host-sch_session", value: r.sessionToken, url, httpOnly: true, secure: true, sameSite: "Lax" },
    { name: "__Host-sch_device", value: r.deviceId, url, httpOnly: true, secure: true, sameSite: "Lax" },
  ]);
  return r;
}

/** Latest email sent to `to` (the server writes to the outbox when there is no EMAIL_API_KEY). */
export async function lastEmailTo(to: string, subject?: RegExp, timeoutMs = 5000) {
  const until = Date.now() + timeoutMs;
  while (Date.now() < until) {
    const files = (() => {
      try {
        return readdirSync(OUTBOX).filter((f) => f.endsWith(".json")).sort();
      } catch {
        return [];
      }
    })();
    for (const f of files.reverse()) {
      const m = JSON.parse(readFileSync(join(OUTBOX, f), "utf8")) as { to: string; subject: string; text: string; html: string };
      if (m.to === to && (!subject || subject.test(m.subject))) return m;
    }
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error(`no email to ${to}`);
}

export const linkIn = (text: string, path: string) => {
  const m = text.match(new RegExp(`https?://\\S+${path.replace(/[/?]/g, "\\$&")}\\S+`));
  if (!m) throw new Error(`no ${path} link in email`);
  return new URL(m[0]).pathname + new URL(m[0]).search;
};

/** An admin session without the passkey ceremony (the ceremony has its own test). */
export async function adminContext(context: BrowserContext, baseURL: string, email = "admin-sesion@prueba.test") {
  const db = testDb();
  const found = await db.select().from(schema.users).where(sql`lower(${schema.users.email}) = ${email}`);
  const userId = found[0]?.id ?? (await db.insert(schema.users).values({ email, isAdmin: true }).returning({ id: schema.users.id }))[0]!.id;
  const token = generateToken();
  await db.insert(schema.adminSessions).values({ userId, tokenHash: hashToken(token), expiresAt: new Date(Date.now() + 3600_000) });
  await context.addCookies([{ name: "__Host-sch_admin", value: token, url: baseURL.replace(/^http:/, "https:"), httpOnly: true, secure: true, sameSite: "Strict" }]);
  return userId;
}
