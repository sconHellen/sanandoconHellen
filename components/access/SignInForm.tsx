"use client";

import { useActionState, useState } from "react";
import { requestLoginCode, signInWithCode, type SignInState } from "@/app/acceso/actions";
import buttons from "@/components/Button.module.css";
import styles from "@/app/acceso/acceso.module.css";

const initial: SignInState = { status: "idle" };

/** Step 2: the emailed code. A blocked or expired code sends the person back to step 1. */
function CodeStep({ email, onBack }: { email: string; onBack: () => void }) {
  const [state, enter, entering] = useActionState(signInWithCode, initial);
  const blocked = state.status === "error";
  return (
    <form action={enter} className={styles.form} noValidate>
      <p className={styles.note} role="status">
        Te enviamos un código de 6 dígitos a <strong>{email}</strong>. Revisa tu bandeja (y la carpeta de spam). Vale 2 días.
      </p>
      <input type="hidden" name="email" value={email} />
      <div className={styles.field}>
        <label htmlFor="code">Código</label>
        <input
          id="code"
          name="code"
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={9}
          required
          autoFocus
          disabled={blocked}
          aria-invalid={state.error ? true : undefined}
          aria-describedby={state.error ? "code-error" : undefined}
        />
        {state.error ? (
          <span id="code-error" className={styles.error} role="alert">
            {state.error}
          </span>
        ) : null}
      </div>
      {blocked ? null : (
        <button className={buttons.primary} type="submit" disabled={entering}>
          {entering ? "Entrando…" : "Entrar"}
        </button>
      )}
      <button type="button" className={blocked ? buttons.primary : buttons.outline} onClick={onBack}>
        {blocked ? "Pedir un código nuevo" : "Pedir otro código"}
      </button>
    </form>
  );
}

/** "Entrar": the purchase email → a 6-digit code by email → this device is in. */
export function SignInForm() {
  const [asked, askCode, asking] = useActionState(requestLoginCode, initial);
  // The answer the person stepped back from (so the email step shows again).
  const [left, setLeft] = useState<SignInState | null>(null);

  if (asked.status === "code" && asked !== left) {
    return <CodeStep email={asked.email ?? ""} onBack={() => setLeft(asked)} />;
  }

  const error = asked.status === "error" ? asked.error : undefined;
  return (
    <form action={askCode} className={styles.form} noValidate>
      <div className={styles.field}>
        <label htmlFor="email">Tu correo de compra</label>
        <input
          id="email"
          name="email"
          type="email"
          autoComplete="email"
          inputMode="email"
          required
          defaultValue={asked.email ?? ""}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? "email-error" : undefined}
        />
        {error ? (
          <span id="email-error" className={styles.error} role="alert">
            {error}
          </span>
        ) : null}
      </div>
      <button className={buttons.primary} type="submit" disabled={asking}>
        {asking ? "Enviando…" : "Enviarme el código"}
      </button>
    </form>
  );
}
