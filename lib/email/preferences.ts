/**
 * Optional emails and how to stop them (2026-12-10). Service emails (access links, new device,
 * your meditation) always go; these kinds can be turned off from the link in each email or with
 * the mail client's own "unsubscribe" button (List-Unsubscribe, RFC 8058 one-click).
 */
import { randomBytes } from "node:crypto";
import { eq } from "drizzle-orm";
import * as schema from "../../db/schema.ts";
import type { Db } from "../../db/types.ts";

const { auditLog, emailPreferences, emailSignups } = schema;

export const OPTIONAL_EMAILS = {
  news: { column: "newsOffAt", label: "las novedades y regalos de Sanando con Hellen" },
  custom_month: { column: "customMonthOffAt", label: "el aviso mensual de tu meditación personalizada" },
} as const;
export type OptionalEmail = keyof typeof OPTIONAL_EMAILS;
export const isOptionalEmail = (v: unknown): v is OptionalEmail => typeof v === "string" && v in OPTIONAL_EMAILS;

const normal = (email: string) => email.trim().toLowerCase();
const TOKEN = /^[A-Za-z0-9_-]{43}$/;

/** The address's link token, created on first use. */
export async function preferenceToken(db: Db, email: string): Promise<string> {
  const address = normal(email);
  await db.insert(emailPreferences).values({ email: address, token: randomBytes(32).toString("base64url") }).onConflictDoNothing({ target: emailPreferences.email });
  const [row] = await db.select({ token: emailPreferences.token }).from(emailPreferences).where(eq(emailPreferences.email, address));
  return row!.token;
}

/** Whether this address asked not to receive this kind of email. */
export async function isOff(db: Db, email: string, kind: OptionalEmail): Promise<boolean> {
  const [row] = await db.select().from(emailPreferences).where(eq(emailPreferences.email, normal(email)));
  return Boolean(row?.[OPTIONAL_EMAILS[kind].column]);
}

export async function preferencesByToken(db: Db, token: string) {
  if (!TOKEN.test(token)) return null;
  const [row] = await db.select().from(emailPreferences).where(eq(emailPreferences.token, token));
  return row ?? null;
}

/** Turns one kind off (off=true) or on again. Returns the address, or null for an unknown token. */
export async function setOptional(db: Db, token: string, kind: OptionalEmail, off: boolean, now: Date): Promise<string | null> {
  const row = await preferencesByToken(db, token);
  if (!row) return null;
  await db
    .update(emailPreferences)
    .set({ [OPTIONAL_EMAILS[kind].column]: off ? (row[OPTIONAL_EMAILS[kind].column] ?? now) : null, updatedAt: now })
    .where(eq(emailPreferences.id, row.id));
  // The gift list keeps its own flag (admin "Regalo" page).
  if (kind === "news") await db.update(emailSignups).set({ unsubscribedAt: off ? now : null }).where(eq(emailSignups.email, row.email));
  await db.insert(auditLog).values({ action: off ? "email_unsubscribed" : "email_resubscribed", subjectType: "email_preferences", subjectId: row.id, metadata: { kind } });
  return row.email;
}

/** Links for one optional email: the page (in the body) and the one-click URL (in the headers). */
export function unsubscribeLinks(base: string, token: string, kind: OptionalEmail) {
  return { page: `${base}/baja/${token}?tipo=${kind}`, oneClick: `${base}/api/baja/${token}?tipo=${kind}` };
}
