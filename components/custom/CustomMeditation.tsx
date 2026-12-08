"use client";

import { useActionState, useState } from "react";
import { sendCustomBrief, type BriefState } from "@/app/(members)/miembros/actions";
import buttons from "@/components/Button.module.css";
import { CRISIS_RESOURCES, CUSTOM_MEDITATION } from "@/config/custom-meditation";
import { YEARLY_MIN_GAP_DAYS } from "@/lib/custom-meditation/allowance";
import styles from "./CustomMeditation.module.css";

export interface CustomItemView {
  key: string;
  /** Shop order waiting for the brief: its order id (the form's slot). */
  orderId: string | null;
  /** "Compra del 3 dic 2026" / "Incluida en Premium · pedida el 3 dic 2026". */
  meta: string;
  brief: { id: string; callName: string; intention: string; dueLabel: string; delivered: boolean; crisis: boolean } | null;
}

/** What Premium lets the person ask for this month (decision of 2026-12-08). */
export interface PremiumView {
  period: "monthly" | "yearly";
  canRequest: boolean;
  waitingPayment: boolean;
  /** Date the next one opens. */
  nextLabel: string;
  yearly: { left: number; total: number; renewsLabel: string } | null;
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

function BriefForm({ slot, defaultName }: { slot: string; defaultName: string }) {
  const orderId = slot;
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
      <input type="hidden" name="slot" value={slot} />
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
        Tu meditación estará lista a más tardar {CUSTOM_MEDITATION.dueDays} días después de enviarlo. {slot === "premium" ? "Incluida en tu Premium." : "Solo se puede enviar una vez."}
      </p>
    </form>
  );
}

function PremiumCard({ premium, defaultName }: { premium: PremiumView; defaultName: string }) {
  const y = premium.yearly;
  return (
    <article className={styles.card} aria-labelledby="premium-personalizada">
      <h3 id="premium-personalizada">
        {premium.canRequest ? (y ? "Pide tu próxima meditación" : "Pide tu meditación de este mes") : "Incluida en tu Premium"}
      </h3>
      <p className={styles.meta}>
        {y
          ? `Te quedan ${y.left} de ${y.total} este año · puedes pedir una cada ${YEARLY_MIN_GAP_DAYS} días. Cada una la crea y revisa Hellen, a mano.`
          : "Una meditación creada para ti cada mes de tu suscripción."}
      </p>
      {premium.canRequest ? (
        <BriefForm slot="premium" defaultName={defaultName} />
      ) : premium.waitingPayment ? (
        <p>Tu último pago está pendiente. La meditación de este mes se abre cuando Hotmart lo confirme.</p>
      ) : y && y.left === 0 ? (
        <p>
          Ya pediste las {y.total} de este año. Se renuevan el <b>{y.renewsLabel}</b>.
        </p>
      ) : y ? (
        <p>
          Podrás pedir la siguiente el <b>{premium.nextLabel}</b>.
        </p>
      ) : (
        <p>
          Ya pediste la de este mes. La próxima se abre el <b>{premium.nextLabel}</b>.
        </p>
      )}
    </article>
  );
}

/**
 * "Tu meditación personalizada" in Mi espacio: what Premium includes this month, and each
 * meditation (shop or Premium) with its form, the wait or the finished audio. Only the owner
 * sees them: they are never listed anywhere else.
 */
export function CustomMeditation({ items, premium, defaultName }: { items: CustomItemView[]; premium: PremiumView | null; defaultName: string }) {
  return (
    <div className={styles.list}>
      {premium ? <PremiumCard premium={premium} defaultName={defaultName} /> : null}
      {items.map((o) => (
        <article key={o.key} className={styles.card}>
          {!o.brief ? (
            <>
              <h3>Cuéntale a Hellen qué quieres trabajar</h3>
              <p className={styles.meta}>{o.meta}</p>
              {o.orderId ? <BriefForm slot={o.orderId} defaultName={defaultName} /> : null}
            </>
          ) : o.brief.delivered ? (
            <>
              <h3>Tu meditación, {o.brief.callName}</h3>
              <p className={styles.meta}>
                {o.meta} · Creada por Hellen solo para ti. Escúchala las veces que quieras; no la escuches mientras conduces.
              </p>
              <audio className={styles.audio} controls controlsList="nodownload" preload="none" src={`/api/media/personalizada/${o.brief.id}`}>
                Tu navegador no puede reproducir este audio.
              </audio>
            </>
          ) : (
            <>
              <h3>Hellen está creando tu meditación</h3>
              <p className={styles.meta}>{o.meta}</p>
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
