"use client";

import { useActionState } from "react";
import { enterWithAdminCode, requestAdminCode, type AdminSignInState } from "@/app/admin/actions";
import buttons from "@/components/Button.module.css";
import styles from "@/app/acceso/acceso.module.css";

/** Email, then the 6-digit code sent there. Same answer for any email (no admin list leaks). */
export function AdminSignIn() {
  const [asked, ask, asking] = useActionState<AdminSignInState, FormData>(requestAdminCode, { status: "idle" });
  const [entered, enter, entering] = useActionState<AdminSignInState, FormData>(enterWithAdminCode, { status: "idle" });
  // The code step shows after asking, and stays while a code was wrong; "blocked" goes back.
  const codeStep = asked.status === "code" && entered.status !== "error";
  const email = entered.email ?? asked.email ?? "";

  if (codeStep) {
    return (
      <form action={enter} className={styles.form} noValidate>
        <p>
          Si <b>{asked.email}</b> puede entrar al panel, le llegó un código de 6 dígitos. Vale 12 horas.
        </p>
        <input type="hidden" name="email" value={asked.email} />
        <div className={styles.field}>
          <label htmlFor="admin-code">Código</label>
          <input id="admin-code" name="code" inputMode="numeric" autoComplete="one-time-code" maxLength={9} required autoFocus aria-invalid={Boolean(entered.error) || undefined} />
          {entered.status === "code" && entered.error ? (
            <span className={styles.error} role="alert">
              {entered.error}
            </span>
          ) : null}
        </div>
        <button type="submit" className={buttons.primary} disabled={entering}>
          {entering ? "Entrando…" : "Entrar al panel"}
        </button>
      </form>
    );
  }

  const error = entered.status === "error" ? entered.error : asked.status === "error" ? asked.error : null;
  return (
    <form action={ask} className={styles.form} noValidate>
      <p>Escribe tu correo de administración y te enviamos un código para entrar.</p>
      <div className={styles.field}>
        <label htmlFor="admin-email">Correo</label>
        <input id="admin-email" name="email" type="email" autoComplete="email" required defaultValue={email} aria-invalid={Boolean(error) || undefined} />
        {error ? (
          <span className={styles.error} role="alert">
            {error}
          </span>
        ) : null}
      </div>
      <button type="submit" className={buttons.primary} disabled={asking}>
        {asking ? "Enviando…" : "Enviarme el código"}
      </button>
    </form>
  );
}
