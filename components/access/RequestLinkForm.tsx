"use client";

import { useActionState } from "react";
import { requestAccessLink, type RequestLinkState } from "@/app/acceso/actions";
import buttons from "@/components/Button.module.css";
import styles from "@/app/acceso/acceso.module.css";

const initial: RequestLinkState = { status: "idle" };

export function RequestLinkForm() {
  const [state, action, pending] = useActionState(requestAccessLink, initial);
  if (state.status === "sent") {
    return (
      <p className={styles.note} role="status">
        Si ese correo tiene una suscripción activa o una compra en la tienda, te enviamos un enlace para entrar. Revisa tu bandeja (y la carpeta de
        spam). El enlace vence en 15 minutos y sirve una sola vez.
      </p>
    );
  }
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
        {pending ? "Enviando…" : "Enviarme el enlace"}
      </button>
    </form>
  );
}
