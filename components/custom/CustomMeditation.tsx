"use client";

import { useActionState, useState } from "react";
import { sendCustomBrief, type BriefState } from "@/app/(members)/miembros/actions";
import buttons from "@/components/Button.module.css";
import { CRISIS_RESOURCES, CUSTOM_MEDITATION } from "@/config/custom-meditation";
import styles from "./CustomMeditation.module.css";

export interface CustomOrderView {
  orderId: string;
  boughtAt: string;
  brief: { id: string; callName: string; intention: string; dueLabel: string; delivered: boolean; crisis: boolean } | null;
}

const initial: BriefState = { status: "idle" };

/** Warm message with help lines, shown at once when the text contains crisis language (brief §9). */
export function CrisisHelp() {
  return (
    <div className={styles.crisis} role="alert">
      <h3>Gracias por confiar esto a Hellen</h3>
      <p>
        Lo que cuentas es importante y no tienes que vivirlo en soledad. Si en algún momento sientes que puedes hacerte daño,
        busca ayuda ahora mismo: habla con alguien de confianza o llama a una de estas líneas.
      </p>
      <ul>
        {CRISIS_RESOURCES.map((r) => (
          <li key={r.country}>
            <b>{r.country}:</b> {r.line}
          </li>
        ))}
      </ul>
      <p>Hellen recibió tu mensaje y lo verá con prioridad. Las meditaciones acompañan, pero no sustituyen la atención médica ni psicológica.</p>
    </div>
  );
}

function BriefForm({ orderId, defaultName }: { orderId: string; defaultName: string }) {
  const [state, action, pending] = useActionState(sendCustomBrief, initial);
  // Controlled fields: React resets uncontrolled forms after an action, and an error must never
  // wipe what the person wrote.
  const [callName, setCallName] = useState(defaultName);
  const [intention, setIntention] = useState("");
  if (state.status === "sent") {
    return state.crisis ? <CrisisHelp /> : <p className={styles.note} role="status">¡Listo! Hellen ya recibió lo que le contaste.</p>;
  }
  return (
    <form action={action} className={styles.form} noValidate>
      <input type="hidden" name="orderId" value={orderId} />
      <div className={styles.field}>
        <label htmlFor={`nombre-${orderId}`}>¿Cómo te gustaría que Hellen te llame en la meditación?</label>
        <input id={`nombre-${orderId}`} name="callName" value={callName} onChange={(e) => setCallName(e.target.value)} maxLength={CUSTOM_MEDITATION.maxCallName} autoComplete="given-name" required />
      </div>
      <div className={styles.field}>
        <label htmlFor={`texto-${orderId}`}>¿Qué te gustaría trabajar?</label>
        <span id={`ayuda-${orderId}`} className={styles.help}>
          Lo que estás viviendo, lo que quieres soltar o atraer, cómo te gustaría sentirte. Escribe con libertad: solo lo lee Hellen.
        </span>
        <textarea
          id={`texto-${orderId}`}
          name="intention"
          rows={7}
          maxLength={CUSTOM_MEDITATION.maxIntention}
          required
          value={intention}
          onChange={(e) => setIntention(e.target.value)}
          aria-describedby={`ayuda-${orderId}${state.error ? ` error-${orderId}` : ""}`}
          aria-invalid={state.status === "error" || undefined}
        />
        <span className={styles.count} aria-live="polite">
          {intention.length} / {CUSTOM_MEDITATION.maxIntention}
        </span>
      </div>
      {state.error ? (
        <p id={`error-${orderId}`} className={styles.error} role="alert">
          {state.error}
        </p>
      ) : null}
      <button className={buttons.primary} type="submit" disabled={pending}>
        {pending ? "Enviando…" : "Enviar a Hellen"}
      </button>
      <p className={styles.small}>
        Tu meditación estará lista a más tardar {CUSTOM_MEDITATION.dueDays} días después de enviarlo. Solo se puede enviar una vez.
      </p>
    </form>
  );
}

/** "Tu meditación personalizada" in Mi espacio: the form, the wait, or the finished audio. */
export function CustomMeditation({ orders, defaultName }: { orders: CustomOrderView[]; defaultName: string }) {
  return (
    <div className={styles.list}>
      {orders.map((o) => (
        <article key={o.orderId} className={styles.card}>
          {!o.brief ? (
            <>
              <h3>Cuéntale a Hellen qué quieres trabajar</h3>
              <p className={styles.meta}>Compra del {o.boughtAt}</p>
              <BriefForm orderId={o.orderId} defaultName={defaultName} />
            </>
          ) : o.brief.delivered ? (
            <>
              <h3>Tu meditación, {o.brief.callName}</h3>
              <p className={styles.meta}>Creada por Hellen solo para ti. Escúchala las veces que quieras; no la escuches mientras conduces.</p>
              <audio className={styles.audio} controls controlsList="nodownload" preload="none" src={`/api/media/personalizada/${o.brief.id}`}>
                Tu navegador no puede reproducir este audio.
              </audio>
            </>
          ) : (
            <>
              <h3>Hellen está creando tu meditación</h3>
              <p>
                Estará lista <b>a más tardar el {o.brief.dueLabel}</b>. Te avisaremos por correo.
              </p>
              {o.brief.crisis ? <CrisisHelp /> : null}
              <details className={styles.details}>
                <summary>Lo que le contaste</summary>
                <p className={styles.quote}>{o.brief.intention}</p>
              </details>
            </>
          )}
        </article>
      ))}
    </div>
  );
}
