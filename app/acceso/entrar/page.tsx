import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { RequestLinkForm } from "@/components/access/RequestLinkForm";
import { getMember } from "@/lib/auth/session";
import styles from "../acceso.module.css";

export const metadata: Metadata = { title: "Entrar" };

export default async function EnterPage({ searchParams }: { searchParams: Promise<{ salida?: string }> }) {
  if (await getMember()) redirect("/miembros");
  const { salida } = await searchParams;
  return (
    <>
      <span className="eyebrow">Tu espacio</span>
      <h1>Entrar</h1>
      {salida ? (
        <p className={styles.note} role="status">
          Cerraste tu sesión en este dispositivo.
        </p>
      ) : null}
      <p>
        Escribe el correo con el que compraste y te enviaremos un enlace para entrar, sin contraseñas. Puedes entrar desde
        cualquier dispositivo: el móvil, la tablet o el ordenador.
      </p>
      <RequestLinkForm />
      <p className={styles.small}>
        ¿Aún no tienes tu plan? <Link href="/#planes">Conoce los planes</Link>.
      </p>
    </>
  );
}
