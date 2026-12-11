import type { Metadata } from "next";
import { RevertEmailForm } from "@/components/access/RevertEmailForm";

export const metadata: Metadata = { title: "Recuperar mi cuenta" };

/** From the "El correo de tu cuenta cambió" notice. Asks before acting (mail scanners open links). */
export default async function RevertEmailPage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token = "" } = await searchParams;
  return (
    <>
      <span className="eyebrow">Seguridad de tu cuenta</span>
      <h1>¿No cambiaste tu correo?</h1>
      <p>Tu cuenta vuelve a este correo y se cierran todas las sesiones abiertas, también la de quien lo cambió. Después entras de nuevo con un código.</p>
      <RevertEmailForm token={token} />
    </>
  );
}
