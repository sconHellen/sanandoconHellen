import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getDb } from "@/db/client";
import { ADMIN_SESSION_DAYS, validateAdminSession, type AdminSession } from "./auth";

const secure = process.env.NODE_ENV === "production";
export const ADMIN_COOKIE = secure ? "__Host-sch_admin" : "sch_admin";
// Strict: the admin cookie is never sent on requests started from other sites.
const base = { httpOnly: true, secure, sameSite: "strict" as const, path: "/" };

export async function setAdminCookie(token: string) {
  (await cookies()).set(ADMIN_COOKIE, token, { ...base, maxAge: ADMIN_SESSION_DAYS * 86_400 });
}
export async function clearAdminCookie() {
  (await cookies()).delete({ name: ADMIN_COOKIE, ...base });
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
