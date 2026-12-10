"use client";

import { useActionState } from "react";
import { requestAdminLoginLink, type EnrollRequestState } from "@/app/admin/actions";
import buttons from "@/components/Button.module.css";
import styles from "@/app/acceso/acceso.module.css";

/** TEMPORARY: sign-in link by email for the admins allowed to skip the passkey. */
export function LinkLoginForm() {
  const [state, action, pending] = useActionState(requestAdminLoginLink, { status: "idle" } as EnrollRequestState);
  if (state.status === "sent") {
    return (
      <p className={styles.note} role="status">
        Si ese correo puede entrar así, le llegó un enlace para entrar al panel (vence en 15 minutos).
      </p>
    );
  }
  return (
    <form action={action} className={styles.form} noValidate>
      <div className={styles.field}>
        <label htmlFor="admin-link-email">Correo autorizado</label>
        <input id="admin-link-email" name="email" type="email" autoComplete="email" required aria-invalid={state.status === "error" || undefined} />
        {state.error ? (
          <span className={styles.error} role="alert">
            {state.error}
          </span>
        ) : null}
      </div>
      <button type="submit" className={buttons.primary} disabled={pending}>
        Enviarme el enlace para entrar
      </button>
    </form>
  );
}
