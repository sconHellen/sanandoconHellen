"use client";

import { useActionState, useState } from "react";
import { saveFreeAccessAction, type FreeAccessState } from "@/app/admin/actions";
import buttons from "@/components/Button.module.css";
import styles from "@/app/admin/(panel)/panel.module.css";

export interface FreeSpace {
  slug: string;
  need: string;
  meditations: { id: string; title: string; minutes: number }[];
}

/**
 * Admin › Gratis: one block per space with its meditations. «Gratis» opens one to everyone
 * (without email or card); «En la portada» picks the free trial of the landing (one of the free ones).
 */
export function FreeAccessForm({ spaces, free, trial }: { spaces: FreeSpace[]; free: readonly string[]; trial: string }) {
  const [state, action, pending] = useActionState(saveFreeAccessAction, { status: "idle" } as FreeAccessState);
  const [checked, setChecked] = useState<Set<string>>(() => new Set(free));
  const [front, setFront] = useState(trial);
  const toggle = (id: string, on: boolean) => {
    const next = new Set(checked);
    if (on) next.add(id);
    else next.delete(id);
    setChecked(next);
    // The landing's trial must stay free: move it to another free one, or leave it for the server to refuse.
    if (!on && id === front) setFront([...next][0] ?? id);
  };
  return (
    <form action={action} className={styles.freeForm}>
      {spaces.map((s) => (
        <fieldset key={s.slug} className={styles.card} data-space={s.slug}>
          <legend className={styles.freeLegend}>{s.need}</legend>
          <ul className={styles.freeList}>
            {s.meditations.map((m) => (
              <li key={m.id} className={styles.freeRow} data-meditation={m.id}>
                <span>
                  {m.title} <span className={styles.muted}>· {m.minutes} min</span>
                </span>
                <span className={styles.freeControls}>
                  <label className={styles.freeCheck}>
                    <input
                      type="checkbox"
                      name="free"
                      value={m.id}
                      checked={checked.has(m.id)}
                      onChange={(e) => toggle(m.id, e.target.checked)}
                      aria-label={`Gratis: ${m.title}`}
                    />
                    <span aria-hidden="true">Gratis</span>
                  </label>
                  <label className={styles.freeTrial}>
                    <input
                      type="radio"
                      name="trial"
                      value={m.id}
                      checked={front === m.id}
                      disabled={!checked.has(m.id)}
                      onChange={() => setFront(m.id)}
                      aria-label={`En la portada: ${m.title}`}
                    />
                    <span aria-hidden="true">En la portada</span>
                  </label>
                </span>
              </li>
            ))}
          </ul>
        </fieldset>
      ))}
      <p>
        <button type="submit" className={buttons.primary} disabled={pending}>
          {pending ? "Guardando…" : "Guardar cambios"}
        </button>
      </p>
      {state.message ? (
        <p role="status" className={state.status === "error" ? styles.alert : styles.muted}>
          {state.message}
        </p>
      ) : null}
    </form>
  );
}
