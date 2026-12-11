import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { SignInForm } from "@/components/access/SignInForm";
import { getMember } from "@/lib/auth/session";
import styles from "../acceso.module.css";

export const metadata: Metadata = { title: "Entrar" };

export default async function EnterPage() {
  if (await getMember()) redirect("/miembros");
  return (
    <>
      <span className="eyebrow">Tu espacio</span>
      <h1>Entrar</h1>
      <p>
        Escribe el correo con el que compraste y te enviaremos un código para entrar, sin contraseñas. Puedes entrar desde
        cualquier dispositivo: el móvil, la tablet o el ordenador.
      </p>
      <SignInForm />
      <p className={styles.small}>
        ¿Aún no tienes tu plan? <Link href="/#planes">Conoce los planes</Link>.
      </p>
    </>
  );
}
