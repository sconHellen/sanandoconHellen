"use client";

import { useActionState } from "react";
import { requestEnrollLink, type EnrollRequestState } from "@/app/admin/actions";
import buttons from "@/components/Button.module.css";
import styles from "@/app/acceso/acceso.module.css";

export function EnrollRequestForm() {
  const [state, action, pending] = useActionState(requestEnrollLink, { status: "idle" } as EnrollRequestState);
  if (state.status === "sent") {
    return (
      <p className={styles.note} role="status">
        Si ese correo puede administrar y aún no tiene passkey, le llegó un enlace para crearla (vence en 15 minutos).
      </p>
    );
  }
  return (
    <form action={action} className={styles.form} noValidate>
      <div className={styles.field}>
        <label htmlFor="admin-email">Tu correo</label>
        <input id="admin-email" name="email" type="email" autoComplete="email" required aria-invalid={state.status === "error" || undefined} />
        {state.error ? (
          <span className={styles.error} role="alert">
            {state.error}
          </span>
        ) : null}
      </div>
      <button type="submit" className={buttons.outline} disabled={pending}>
        Enviarme el enlace
      </button>
    </form>
  );
}
