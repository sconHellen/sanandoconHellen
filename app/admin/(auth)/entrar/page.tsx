import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { EnrollRequestForm } from "@/components/admin/EnrollRequestForm";
import { LinkLoginForm } from "@/components/admin/LinkLoginForm";
import { PasskeyLogin } from "@/components/admin/PasskeyLogin";
import { linkLoginEmails } from "@/lib/admin/auth";
import { getAdmin } from "@/lib/admin/session";
import styles from "@/app/acceso/acceso.module.css";

export const metadata: Metadata = { title: "Entrar" };

export default async function AdminSignIn() {
  if (await getAdmin()) redirect("/admin");
  return (
    <>
      <span className="eyebrow">Administración</span>
      <h1>Panel de Sanando con Hellen</h1>
      <p>Entra con la passkey de tu dispositivo: la huella, la cara o el PIN.</p>
      <PasskeyLogin />
      {linkLoginEmails().size ? (
        <details className={styles.note}>
          <summary>Entrar con un enlace a mi correo</summary>
          <p className={styles.small}>Solo para las cuentas autorizadas a entrar sin passkey.</p>
          <LinkLoginForm />
        </details>
      ) : null}
      <details className={styles.note}>
        <summary>¿Primera vez o perdiste tu dispositivo?</summary>
        <p className={styles.small}>
          Te enviamos un enlace para crear tu passkey. Solo funciona si aún no tienes ninguna; si perdiste tu dispositivo,
          pide a la otra persona administradora que borre tu passkey desde «Seguridad».
        </p>
        <EnrollRequestForm />
      </details>
    </>
  );
}
