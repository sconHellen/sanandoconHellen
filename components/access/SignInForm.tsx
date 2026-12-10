"use client";

import { useActionState } from "react";
import { signInWithEmail, type SignInState } from "@/app/acceso/actions";
import buttons from "@/components/Button.module.css";
import styles from "@/app/acceso/acceso.module.css";

const initial: SignInState = { status: "idle" };

/** "Entrar": the purchase email and nothing else. */
export function SignInForm() {
  const [state, action, pending] = useActionState(signInWithEmail, initial);
  return (
    <form action={action} className={styles.form} noValidate>
      <div className={styles.field}>
        <label htmlFor="email">Tu correo de compra</label>
        <input
          id="email"
          name="email"
          type="email"
          autoComplete="email"
          inputMode="email"
          required
          aria-invalid={state.status === "error" || undefined}
          aria-describedby={state.error ? "email-error" : undefined}
        />
        {state.error ? (
          <span id="email-error" className={styles.error} role="alert">
            {state.error}
          </span>
        ) : null}
      </div>
      <button className={buttons.primary} type="submit" disabled={pending}>
        {pending ? "Entrando…" : "Entrar"}
      </button>
    </form>
  );
}
