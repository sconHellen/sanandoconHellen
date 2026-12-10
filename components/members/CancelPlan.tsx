"use client";

import { useActionState, useId, useRef } from "react";
import { cancelMyPlan, type CancelState } from "@/app/(members)/miembros/actions";
import buttons from "@/components/Button.module.css";
import styles from "./CancelPlan.module.css";

const HOTMART_PURCHASES = "https://consumer.hotmart.com";
const fmt = (iso: string) => new Intl.DateTimeFormat("es", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Malta" }).format(new Date(iso));

/**
 * "Cancelar mi plan" in "Mi plan": a confirmation, then Hotmart stops the renewal. If Hotmart
 * cannot do it right now, the steps to cancel in Hotmart → Mis compras are shown instead.
 */
export function CancelPlan({ subscriptionId, planName, periodEnd }: { subscriptionId: string; planName: string; periodEnd: string | null }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [state, action, pending] = useActionState<CancelState, FormData>(cancelMyPlan, { status: "idle" });

  if (state.status === "done") {
    return (
      <p className={styles.done} role="status">
        Listo, tu plan ya no se renovará.{state.until ? ` Conservas el acceso hasta el ${fmt(state.until)}.` : ""} Hotmart te enviará la confirmación por correo.
      </p>
    );
  }

  return (
    <>
      <button type="button" className={styles.link} onClick={() => dialog.current?.showModal()}>
        Cancelar mi plan
      </button>
      <dialog ref={dialog} className={styles.dialog} aria-labelledby={titleId} onClick={(e) => e.target === e.currentTarget && dialog.current?.close()}>
        <form action={action} className={styles.box}>
          <input type="hidden" name="subscription" value={subscriptionId} />
          <h2 id={titleId}>¿Cancelar tu plan {planName}?</h2>
          <p>
            Tu plan dejará de renovarse y no se te volverá a cobrar.{" "}
            {periodEnd ? `Conservas el acceso hasta el ${fmt(periodEnd)}.` : "Conservas el acceso hasta el final del periodo que ya pagaste."} Las meditaciones personalizadas que ya recibiste siguen siendo tuyas.
          </p>
          {state.status === "error" ? (
            <div className={styles.error} role="alert">
              <p>No pudimos cancelarlo desde aquí en este momento. Puedes hacerlo tú en un minuto:</p>
              <ol>
                <li>
                  Entra a tu cuenta de Hotmart: <a href={HOTMART_PURCHASES} target="_blank" rel="noopener noreferrer">consumer.hotmart.com</a>
                </li>
                <li>Abre <strong>Mis compras</strong> y elige Sanando con Hellen.</li>
                <li>Pulsa <strong>Cancelar suscripción</strong>.</li>
              </ol>
              <p>
                O escríbenos a <a href="mailto:privacidad@sanandoconhellen.com">privacidad@sanandoconhellen.com</a> y lo hacemos por ti.
              </p>
            </div>
          ) : null}
          <button type="submit" className={buttons.outline} disabled={pending}>
            {pending ? "Cancelando…" : "Sí, cancelar mi plan"}
          </button>
          <button type="button" className={buttons.primary} onClick={() => dialog.current?.close()} autoFocus>
            Mantener mi plan
          </button>
        </form>
      </dialog>
    </>
  );
}
