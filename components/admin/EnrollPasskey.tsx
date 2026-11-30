"use client";

import { startRegistration } from "@simplewebauthn/browser";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { completeEnroll, startEnroll } from "@/app/admin/actions";
import buttons from "@/components/Button.module.css";
import styles from "@/app/acceso/acceso.module.css";

export function EnrollPasskey({ token }: { token: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function go() {
    setBusy(true);
    setError(null);
    try {
      const start = await startEnroll(token);
      if (!start.ok) {
        setError("Este enlace ya no es válido. Pide uno nuevo.");
        return;
      }
      const response = await startRegistration({ optionsJSON: start.options });
      const r = await completeEnroll(token, response);
      if (r.ok) router.replace("/admin");
      else setError("No pudimos guardar tu passkey. Pide un enlace nuevo e inténtalo otra vez.");
    } catch {
      setError("Se canceló la creación de la passkey. Puedes volver a intentarlo.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={styles.form}>
      <button type="button" className={buttons.primary} onClick={go} disabled={busy}>
        {busy ? "Esperando a tu dispositivo…" : "Crear mi passkey"}
      </button>
      {error ? (
        <p className={styles.error} role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
