"use client";

import Link from "next/link";
import { useActionState } from "react";
import { revokeDevice, type RevokeState } from "@/app/acceso/actions";
import buttons from "@/components/Button.module.css";
import styles from "@/app/acceso/acceso.module.css";

export function RevokeForm({ token }: { token: string }) {
  const [state, action, pending] = useActionState(revokeDevice, { status: "idle" } as RevokeState);
  if (state.status === "done") {
    return (
      <>
        <p className={styles.note} role="status">
          Listo: desconectamos ese dispositivo. Ahora pide un enlace nuevo desde tu dispositivo de siempre.
        </p>
        <Link className={buttons.primary} href="/acceso/entrar">
          Pedir un enlace
        </Link>
      </>
    );
  }
  return (
    <form action={action} className={styles.form}>
      <input type="hidden" name="token" value={token} />
      {state.status === "error" ? (
        <p className={styles.error} role="alert">
          Este enlace ya no es válido (vence a los 7 días y sirve una vez). Si sigues viendo algo extraño, responde al correo y
          te ayudamos.
        </p>
      ) : null}
      <button className={buttons.primary} type="submit" disabled={pending}>
        Desconectar ese dispositivo
      </button>
    </form>
  );
}
