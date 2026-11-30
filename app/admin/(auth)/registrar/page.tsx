import type { Metadata } from "next";
import Link from "next/link";
import buttons from "@/components/Button.module.css";
import { EnrollPasskey } from "@/components/admin/EnrollPasskey";
import { getDb } from "@/db/client";
import { enrollLinkUser } from "@/lib/admin/auth";

export const metadata: Metadata = { title: "Crear passkey" };

export default async function EnrollPage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token = "" } = await searchParams;
  const user = token ? await enrollLinkUser(getDb(), token, new Date()) : null;
  if (!user) {
    return (
      <>
        <h1>Este enlace ya no sirve</h1>
        <p>Puede que ya se haya usado o que hayan pasado más de 15 minutos.</p>
        <Link className={buttons.primary} href="/admin/entrar">
          Volver
        </Link>
      </>
    );
  }
  return (
    <>
      <span className="eyebrow">Administración</span>
      <h1>Crea tu passkey</h1>
      <p>
        Tu dispositivo te pedirá la huella, la cara o el PIN. Desde entonces entrarás al panel con eso, sin contraseñas ni
        correos. Cuenta: <strong>{user.email}</strong>.
      </p>
      <EnrollPasskey token={token} />
    </>
  );
}
