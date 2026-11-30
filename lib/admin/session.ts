import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getDb } from "@/db/client";
import { SITE_URL } from "@/lib/site";
import { ADMIN_SESSION_HOURS, relyingPartyFrom, validateAdminSession, type AdminSession } from "./auth";

const secure = process.env.NODE_ENV === "production";
export const ADMIN_COOKIE = secure ? "__Host-sch_admin" : "sch_admin";
export const CHALLENGE_COOKIE = secure ? "__Host-sch_webauthn" : "sch_webauthn";
// Strict: the admin cookie is never sent on requests started from other sites.
const base = { httpOnly: true, secure, sameSite: "strict" as const, path: "/" };

export const relyingParty = () => relyingPartyFrom(SITE_URL);

export async function setAdminCookie(token: string) {
  (await cookies()).set(ADMIN_COOKIE, token, { ...base, maxAge: ADMIN_SESSION_HOURS * 3600 });
}
export async function clearAdminCookie() {
  (await cookies()).delete({ name: ADMIN_COOKIE, ...base });
}
export async function setChallengeCookie(key: string) {
  (await cookies()).set(CHALLENGE_COOKIE, key, { ...base, maxAge: 5 * 60 });
}
export async function takeChallengeCookie(): Promise<string | undefined> {
  const jar = await cookies();
  const v = jar.get(CHALLENGE_COOKIE)?.value;
  jar.delete({ name: CHALLENGE_COOKIE, ...base });
  return v;
}

export const getAdmin = cache(async (): Promise<AdminSession | null> => {
  if (!process.env.DATABASE_URL) return null;
  const token = (await cookies()).get(ADMIN_COOKIE)?.value;
  return token ? validateAdminSession(getDb(), token, new Date()) : null;
});

/** Guard for every admin page, action and download. */
export async function requireAdmin(): Promise<AdminSession> {
  const a = await getAdmin();
  if (!a) redirect("/admin/entrar");
  return a;
}
