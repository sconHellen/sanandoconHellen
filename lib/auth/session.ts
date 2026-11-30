import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { ACCESS } from "@/config/access";
import { getDb } from "@/db/client";
import { pendingLegal, userEntitlements, validateSession, type LegalKind, type ValidSession } from "./service";

const secure = process.env.NODE_ENV === "production";
/** "__Host-" binds the cookie to this exact host over HTTPS (no Domain, Path=/). Not usable on http://localhost. */
export const SESSION_COOKIE = secure ? "__Host-sch_session" : "sch_session";
export const DEVICE_COOKIE = secure ? "__Host-sch_device" : "sch_device";

const base = { httpOnly: true, secure, sameSite: "lax" as const, path: "/" };

export async function setSessionCookies(sessionToken: string, deviceId: string) {
  const jar = await cookies();
  jar.set(SESSION_COOKIE, sessionToken, { ...base, maxAge: ACCESS.sessionDays * 24 * 3600 });
  jar.set(DEVICE_COOKIE, deviceId, { ...base, maxAge: 400 * 24 * 3600 });
}

/** Remembers a device waiting for review, so that after approval this browser is recognised. */
export async function setDeviceCookie(deviceId: string) {
  (await cookies()).set(DEVICE_COOKIE, deviceId, { ...base, maxAge: 400 * 24 * 3600 });
}

export async function clearSessionCookie() {
  (await cookies()).delete({ name: SESSION_COOKIE, ...base });
}

export interface Member extends ValidSession {
  entitlements: Set<string>;
  pendingLegal: LegalKind[];
}

/** The signed-in member for this request (memoised per request), or null. */
export const getMember = cache(async (): Promise<Member | null> => {
  if (!process.env.DATABASE_URL) return null;
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const db = getDb();
  const now = new Date();
  const session = await validateSession(db, token, now);
  if (!session) return null;
  const [ents, legal] = await Promise.all([userEntitlements(db, session.userId, now), pendingLegal(db, session.userId)]);
  return { ...session, entitlements: ents, pendingLegal: legal };
});

/** Guard for member pages: signed in, legal accepted. Access to content is checked per item. */
export async function requireMember(): Promise<Member> {
  const member = await getMember();
  if (!member) redirect("/acceso/entrar");
  if (member.pendingLegal.length) redirect("/acceso/terminos");
  return member;
}
