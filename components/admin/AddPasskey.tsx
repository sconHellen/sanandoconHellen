"use client";

import { startRegistration } from "@simplewebauthn/browser";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { completeAddPasskey, startAddPasskey } from "@/app/admin/actions";
import buttons from "@/components/Button.module.css";

export function AddPasskey() {
  const router = useRouter();
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  async function go() {
    setBusy(true);
    setMsg(null);
    try {
      const optionsJSON = await startAddPasskey();
      const r = await completeAddPasskey(await startRegistration({ optionsJSON }));
      setMsg(r.ok ? "Passkey añadida." : "No se pudo guardar la passkey.");
      router.refresh();
    } catch {
      setMsg("Se canceló, o este dispositivo ya tiene una passkey del panel.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div>
      <button type="button" className={`${buttons.primary} ${buttons.small}`} onClick={go} disabled={busy}>
        Añadir passkey de este dispositivo
      </button>
      {msg ? <p role="status">{msg}</p> : null}
    </div>
  );
}
