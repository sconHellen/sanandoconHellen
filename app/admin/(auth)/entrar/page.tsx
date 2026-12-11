import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AdminSignIn } from "@/components/admin/AdminSignIn";
import { getAdmin } from "@/lib/admin/session";

export const metadata: Metadata = { title: "Entrar" };

/** Only the email field; the code arrives by email (owners, 2026-12-11). */
export default async function AdminSignInPage() {
  if (await getAdmin()) redirect("/admin");
  return (
    <>
      <span className="eyebrow">Administración</span>
      <h1>Panel de Sanando con Hellen</h1>
      <AdminSignIn />
    </>
  );
}
