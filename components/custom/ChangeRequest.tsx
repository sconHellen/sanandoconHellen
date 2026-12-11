"use client";

import { useActionState, useState } from "react";
import { requestCustomChange, type ChangeRequestState } from "@/app/(members)/miembros/actions";
import buttons from "@/components/Button.module.css";
import { CUSTOM_MEDITATION } from "@/config/custom-meditation";
import { CrisisHelp } from "./CustomMeditation";
import styles from "./ChangeRequest.module.css";

export interface ChangeRequestView {
  status: "can" | "pending" | "closed";
  /** Last day to ask (after delivery), already formatted. */
  untilLabel: string | null;
  pending: { message: string; sentLabel: string; replyLabel: string } | null;
  answered: { id: string; message: string; sentLabel: string; answeredLabel: string }[];
}

const fmtDay = (iso: string) => new Date(iso).toLocaleDateString("es-ES", { dateStyle: "long", timeZone: "Europe/Malta" });

/**
 * "¿Quieres cambiar algo?" under a sent personalised-meditation form (owners, 2026-12-11): the
 * person writes what to change; Hellen gets it by email and replies within changeReplyDays.
 */
export function ChangeRequest({ id, view }: { id: string; view: ChangeRequestView }) {
  const [state, action, pending] = useActionState<ChangeRequestState, FormData>(requestCustomChange, { status: "idle" });
  const [length, setLength] = useState(0);
  const days = CUSTOM_MEDITATION.changeReplyDays;

  let body: React.ReactNode;
  if (state.status === "sent") {
    body = (
      <>
        <p role="status" className={styles.done}>
          Gracias por contárselo. Hellen recibió tu pedido y te responderá a tu correo <b>a más tardar el {fmtDay(state.replyBy!)}</b>.
        </p>
        {state.crisis ? <CrisisHelp /> : null}
      </>
    );
  } else if (view.status === "pending" && view.pending) {
    body = (
      <>
        <p>
          Hellen recibió tu pedido del {view.pending.sentLabel} y te responderá a tu correo <b>a más tardar el {view.pending.replyLabel}</b>. Cuando
          lo haga, podrás enviar otro si lo necesitas.
        </p>
        <blockquote className={styles.quote}>{view.pending.message}</blockquote>
      </>
    );
  } else if (view.status === "closed") {
    body = <p>El plazo para pedir cambios de esta meditación terminó el {view.untilLabel}. Si necesitas algo, responde al correo en el que te llegó.</p>;
  } else {
    body = (
      <form action={action} className={styles.form} noValidate>
        <p>
          ¿Te equivocaste en algo o quieres ajustar tu meditación? Cuéntaselo a Hellen. Detrás de cada meditación hay una persona real que la lee y la
          crea con calma, por eso te responderá a tu correo <b>en un máximo de {days} días</b>.
          {view.untilLabel ? ` Puedes pedir cambios hasta el ${view.untilLabel}.` : ""}
        </p>
        <input type="hidden" name="id" value={id} />
        <label htmlFor="cambio-mensaje" className={styles.label}>
          ¿Qué quieres cambiar?
        </label>
        <textarea
          id="cambio-mensaje"
          name="message"
          rows={5}
          minLength={CUSTOM_MEDITATION.minChange}
          maxLength={CUSTOM_MEDITATION.maxChange}
          required
          onChange={(e) => setLength(e.target.value.length)}
          aria-invalid={state.status === "error" || undefined}
          aria-describedby="cambio-cuenta"
        />
        <span id="cambio-cuenta" className={styles.meta}>
          {length} / {CUSTOM_MEDITATION.maxChange}
        </span>
        {state.status === "error" ? (
          <span role="alert" className={styles.error}>
            {state.error}
          </span>
        ) : null}
        <button type="submit" className={buttons.primary} disabled={pending}>
          {pending ? "Enviando…" : "Enviar mi cambio a Hellen"}
        </button>
      </form>
    );
  }

  return (
    <section id="cambio" className={styles.box} aria-labelledby="cambio-titulo">
      <h2 id="cambio-titulo">¿Quieres cambiar algo?</h2>
      {body}
      {view.answered.length ? (
        <details className={styles.history}>
          <summary>Tus pedidos anteriores ({view.answered.length})</summary>
          <ul>
            {view.answered.map((h) => (
              <li key={h.id}>
                <span className={styles.meta}>
                  Enviado el {h.sentLabel} · respondido el {h.answeredLabel}
                </span>
                <p className={styles.quote}>{h.message}</p>
              </li>
            ))}
          </ul>
        </details>
      ) : null}
    </section>
  );
}
