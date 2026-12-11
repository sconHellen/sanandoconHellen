"use client";

import Link from "next/link";
import { useActionState } from "react";
import { ACCESS } from "@/config/access";
import { revertEmail, type RevokeState } from "@/app/acceso/actions";
import buttons from "@/components/Button.module.css";
import styles from "@/app/acceso/acceso.module.css";

export function RevertEmailForm({ token }: { token: string }) {
  const [state, action, pending] = useActionState(revertEmail, { status: "idle" } as RevokeState);
  if (state.status === "done") {
    return (
      <>
        <p className={styles.note} role="status">
          Listo: tu cuenta volvió a este correo y cerramos todas las sesiones. Entra de nuevo pidiendo un código con este correo.
        </p>
        <Link className={buttons.primary} href="/acceso/entrar">
          Entrar a mi espacio
        </Link>
      </>
    );
  }
  return (
    <form action={action} className={styles.form}>
      <input type="hidden" name="token" value={token} />
      {state.status === "error" ? (
        <p className={styles.error} role="alert">
          Este enlace ya no es válido (sirve una vez y vence a los {ACCESS.emailChangeRevertDays} días). Responde al correo y te ayudamos a recuperar tu cuenta.
        </p>
      ) : null}
      <button className={buttons.primary} type="submit" disabled={pending}>
        Recuperar mi cuenta
      </button>
    </form>
  );
}
