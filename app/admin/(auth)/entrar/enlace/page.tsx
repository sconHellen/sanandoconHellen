import type { Metadata } from "next";
import Link from "next/link";
import buttons from "@/components/Button.module.css";
import { confirmAdminLoginLink } from "@/app/admin/actions";
import { getDb } from "@/db/client";
import { adminLoginLinkUser } from "@/lib/admin/auth";

export const metadata: Metadata = { title: "Entrar al panel" };

export default async function AdminLinkSignIn({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token = "" } = await searchParams;
  const user = token ? await adminLoginLinkUser(getDb(), token, new Date()) : null;
  if (!user) {
    return (
      <>
        <h1>Este enlace ya no sirve</h1>
        <p>Puede que ya se haya usado o que hayan pasado más de 15 minutos. Pide otro desde la página de entrada.</p>
        <Link className={buttons.primary} href="/admin/entrar">
          Volver
        </Link>
      </>
    );
  }
  return (
    <>
      <span className="eyebrow">Administración</span>
      <h1>Entrar al panel</h1>
      <p>
        Cuenta: <strong>{user.email}</strong>. La sesión dura 12 horas en este navegador.
      </p>
      <form action={confirmAdminLoginLink}>
        <input type="hidden" name="token" value={token} />
        <button type="submit" className={buttons.primary}>
          Entrar al panel
        </button>
      </form>
    </>
  );
}
