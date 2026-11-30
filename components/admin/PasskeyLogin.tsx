"use client";

import { startAuthentication } from "@simplewebauthn/browser";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { completeLogin, startLogin } from "@/app/admin/actions";
import buttons from "@/components/Button.module.css";
import styles from "@/app/acceso/acceso.module.css";

export function PasskeyLogin() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function go() {
    setBusy(true);
    setError(null);
    try {
      const optionsJSON = await startLogin();
      const response = await startAuthentication({ optionsJSON });
      const r = await completeLogin(response);
      if (r.ok) router.replace("/admin");
      else setError("No pudimos comprobar tu passkey. Inténtalo de nuevo.");
    } catch {
      setError("Se canceló o este dispositivo no tiene una passkey del panel.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={styles.form}>
      <button type="button" className={buttons.primary} onClick={go} disabled={busy}>
        {busy ? "Esperando a tu dispositivo…" : "Entrar con passkey"}
      </button>
      {error ? (
        <p className={styles.error} role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
