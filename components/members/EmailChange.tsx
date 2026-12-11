"use client";

import { useActionState, useEffect, useState } from "react";
import { confirmEmailChangeCode, requestEmailChange, type EmailChangeState } from "@/app/(members)/miembros/cuenta/actions";
import buttons from "@/components/Button.module.css";
import styles from "./EmailChange.module.css";

/**
 * "Cambiar mi correo" (decision of 2026-12-11): the new address, then the code sent there.
 * The old address gets a notice with «No fui yo». `pendingEmail`: a code already on its way.
 */
export function EmailChange({ pendingEmail }: { pendingEmail: string | null }) {
  const [open, setOpen] = useState(Boolean(pendingEmail));
  const [asked, ask, asking] = useActionState<EmailChangeState, FormData>(requestEmailChange, pendingEmail ? { status: "code", email: pendingEmail } : { status: "idle" });
  const [confirmed, confirm, confirming] = useActionState<EmailChangeState, FormData>(confirmEmailChangeCode, { status: "idle" });

  // Which step shows: a new code moves to step 2; a code that can no longer work (expired,
  // too many tries) goes back to step 1 with its message.
  const [phase, setPhase] = useState<"email" | "code">(pendingEmail ? "code" : "email");
  const [message, setMessage] = useState<string | null>(null);
  useEffect(() => {
    if (asked.status === "code") setPhase("code");
    setMessage(asked.status === "error" ? (asked.error ?? null) : null);
  }, [asked]);
  useEffect(() => {
    if (confirmed.status === "error") {
      setPhase("email");
      setMessage(confirmed.error ?? null);
    }
  }, [confirmed]);

  if (confirmed.status === "done") {
    return (
      <p className={styles.done} role="status">
        Listo: desde ahora tu cuenta usa <b>{confirmed.email}</b>. Enviamos un aviso a tu correo anterior por si no fuiste tú.
      </p>
    );
  }
  if (!open) {
    return (
      <p>
        <button type="button" className={`${buttons.outline} ${buttons.small}`} onClick={() => setOpen(true)}>
          Cambiar mi correo
        </button>
      </p>
    );
  }
  const codeStep = phase === "code";
  return (
    <div className={styles.box}>
      {codeStep ? (
        <form action={confirm} className={styles.form}>
          <p>
            Te enviamos un código a <b>{asked.email}</b>. Escríbelo aquí para confirmar que ese correo es tuyo.
          </p>
          <label>
            <span>Código</span>
            <input name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9 ]*" maxLength={9} required autoFocus />
          </label>
          {confirmed.status === "code" && confirmed.error ? (
            <p className={styles.error} role="alert">
              {confirmed.error}
            </p>
          ) : null}
          <div className={styles.row}>
            <button type="submit" className={buttons.primary} disabled={confirming}>
              {confirming ? "Confirmando…" : "Confirmar mi nuevo correo"}
            </button>
          </div>
        </form>
      ) : null}
      <form action={ask} className={styles.form}>
        {codeStep ? (
          <p className={styles.small}>¿No llegó o escribiste mal el correo? Pide otro código:</p>
        ) : (
          <p>Escribe tu nuevo correo. Te enviaremos un código para confirmar que es tuyo; a tu correo actual le llegará un aviso.</p>
        )}
        <label>
          <span>Nuevo correo</span>
          <input name="email" type="email" autoComplete="email" maxLength={254} required defaultValue={asked.email ?? ""} />
        </label>
        {message ? (
          <p className={styles.error} role="alert">
            {message}
          </p>
        ) : null}
        <div className={styles.row}>
          <button type="submit" className={codeStep ? `${buttons.outline} ${buttons.small}` : buttons.primary} disabled={asking}>
            {asking ? "Enviando…" : codeStep ? "Enviar otro código" : "Enviarme el código"}
          </button>
          {codeStep ? null : (
            <button type="button" className={`${buttons.outline} ${buttons.small}`} onClick={() => setOpen(false)}>
              Cancelar
            </button>
          )}
        </div>
      </form>
    </div>
  );
}
