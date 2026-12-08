"use client";

import Link from "next/link";
import { useActionState, useEffect, useRef, useState } from "react";
import { sendCustomBrief, type BriefState } from "@/app/(members)/miembros/actions";
import { CUSTOM_MEDITATION } from "@/config/custom-meditation";
import { FORM_SECTIONS, type Field } from "@/lib/custom-meditation/form";
import { CrisisHelp } from "./CustomMeditation";
import styles from "./CustomForm.module.css";

const initial: BriefState = { status: "idle" };

/** "Tu meditación ya está en camino" (Hellen's design): shown once the form is sent. */
export function CustomThanks({ crisis }: { crisis?: boolean }) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus(), []);
  return (
    <div className={styles.thanks}>
      <div className={styles.orb} aria-hidden="true">
        <svg width="44" height="44" viewBox="0 0 24 24" fill="none" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 20s-7-4.5-7-10a4 4 0 0 1 7-2.5A4 4 0 0 1 19 10c0 5.5-7 10-7 10z" />
        </svg>
      </div>
      <h1 ref={heading} tabIndex={-1}>
        Tu meditación ya está en camino
      </h1>
      <p className={styles.when}>
        La recibirás en tu correo <strong>en los próximos {CUSTOM_MEDITATION.dueDays} días</strong> a partir de hoy.
      </p>
      {crisis ? <CrisisHelp /> : null}
      <div className={styles.how}>
        <p>Tu meditación no es automática. Hellen lee tus respuestas, escribe tu meditación pensando en ti, la revisa, prepara el audio, elige la música y te la envía.</p>
        <ol className={styles.steps}>
          <li>Lee lo que compartiste</li>
          <li>Escribe y revisa tu meditación</li>
          <li>Prepara el audio y la música</li>
          <li>Te la envía a tu correo</li>
        </ol>
      </div>
      <p className={styles.muted}>Mientras tanto, puedes seguir explorando tus espacios.</p>
      <Link className={styles.cta} href="/miembros">
        Volver a mis espacios
      </Link>
    </div>
  );
}

/**
 * Hellen's personalised-meditation form (2026-12-08): five sections, chips for the choices.
 * Every answer stays in React state, so an error never wipes what the person wrote.
 */
export function CustomForm({ slot, defaultName, defaultEmail }: { slot: string; defaultName: string; defaultEmail: string }) {
  const [state, action, pending] = useActionState(sendCustomBrief, initial);
  const [text, setText] = useState<Record<string, string>>({ nombre: defaultName, correo: defaultEmail });
  const [picks, setPicks] = useState<Record<string, string[]>>({});
  const [checks, setChecks] = useState<Record<string, boolean>>({});
  const form = useRef<HTMLFormElement>(null);

  // On an error, take the person to the question.
  useEffect(() => {
    if (state.status !== "error" || !state.field) return;
    const el = form.current?.querySelector<HTMLElement>(`[data-q="${state.field}"]`);
    el?.scrollIntoView({ block: "center" });
    el?.querySelector<HTMLElement>("input, textarea")?.focus({ preventScroll: true });
  }, [state]);

  if (state.status === "sent") return <CustomThanks crisis={state.crisis} />;

  const toggle = (f: Extract<Field, { kind: "choice" }>, option: string) =>
    setPicks((p) => {
      const cur = p[f.id] ?? [];
      return { ...p, [f.id]: f.multi ? (cur.includes(option) ? cur.filter((x) => x !== option) : [...cur, option]) : [option] };
    });

  const errorFor = (id: string) => (state.status === "error" && state.field === id ? state.error : undefined);

  const field = (f: Field) => {
    const err = errorFor(f.id);
    const errId = `${f.id}-error`;
    const opt = "optional" in f && f.optional ? <span className={styles.opt}>(opcional)</span> : null;
    if (f.kind === "text" || f.kind === "area") {
      const common = {
        id: f.id,
        name: f.id,
        placeholder: f.ph,
        value: text[f.id] ?? "",
        maxLength: f.max ?? 1500,
        required: !f.optional,
        "aria-invalid": err ? true : undefined,
        "aria-describedby": err ? errId : undefined,
      };
      return (
        <div key={f.id} className={styles.q} data-q={f.id}>
          <label htmlFor={f.id}>
            {f.label} {opt}
          </label>
          {f.kind === "text" ? (
            <input
              {...common}
              type={f.type ?? "text"}
              autoComplete={f.id === "nombre" ? "given-name" : f.id === "correo" ? "email" : f.id === "pais" ? "country-name" : "off"}
              onChange={(e) => setText((t) => ({ ...t, [f.id]: e.target.value }))}
            />
          ) : (
            <textarea {...common} rows={3} onChange={(e) => setText((t) => ({ ...t, [f.id]: e.target.value }))} />
          )}
          {err ? (
            <span id={errId} className={styles.error}>
              {err}
            </span>
          ) : null}
        </div>
      );
    }
    if (f.kind === "choice") {
      const cur = picks[f.id] ?? [];
      return (
        <fieldset key={f.id} className={styles.q} data-q={f.id} aria-invalid={err ? true : undefined} aria-describedby={err ? errId : undefined}>
          <legend>
            {f.label} <span className={styles.opt}>{f.hint ?? (f.multi ? "Puedes elegir varias" : "")}</span>
          </legend>
          <div className={styles.chips}>
            {f.options.map((o) => (
              <label key={o} className={styles.chip}>
                <input type={f.multi ? "checkbox" : "radio"} name={f.id} value={o} checked={cur.includes(o)} onChange={() => toggle(f, o)} />
                {o}
              </label>
            ))}
          </div>
          {err ? (
            <span id={errId} className={styles.error}>
              {err}
            </span>
          ) : null}
        </fieldset>
      );
    }
    return (
      <div key={f.id} className={`${styles.q} ${styles.check}`} data-q={f.id}>
        <input
          id={f.id}
          name={f.id}
          type="checkbox"
          checked={Boolean(checks[f.id])}
          onChange={(e) => setChecks((c) => ({ ...c, [f.id]: e.target.checked }))}
          aria-invalid={err ? true : undefined}
          aria-describedby={err ? errId : undefined}
        />
        <label htmlFor={f.id}>{f.label}</label>
        {err ? (
          <span id={errId} className={styles.error}>
            {err}
          </span>
        ) : null}
      </div>
    );
  };

  return (
    <form ref={form} action={action} className={styles.form} noValidate>
      <input type="hidden" name="slot" value={slot} />
      <header className={styles.head}>
        <span className={styles.eyebrow}>Meditación personalizada</span>
        <h1>Una meditación creada solo para ti</h1>
        <p>Cuéntame un poco de ti. Con tus respuestas, Hellen crea una meditación con tu nombre, tu intención y tu momento de vida.</p>
      </header>

      {FORM_SECTIONS.map((s) => (
        <section key={s.n} className={styles.section} aria-labelledby={`seccion-${s.n}`}>
          <div className={styles.sectionHead}>
            <span className={styles.num} aria-hidden="true">
              {s.n}
            </span>
            <div>
              <h2 id={`seccion-${s.n}`}>{s.title}</h2>
              <span className={styles.sub}>{s.sub}</span>
            </div>
          </div>
          {s.fields.map(field)}
        </section>
      ))}

      <div className={styles.send}>
        {state.status === "error" && !state.field ? (
          <p className={styles.error} role="alert">
            {state.error}
          </p>
        ) : state.status === "error" ? (
          <p className={styles.error} role="alert">
            Revisa una respuesta: {state.error}
          </p>
        ) : null}
        <button type="submit" className={styles.cta} disabled={pending}>
          {pending ? "Enviando…" : "Crear mi meditación ✦"}
        </button>
        <p className={styles.muted}>Recibirás tu meditación en tu correo. Tus respuestas son privadas y solo se usan para crearla.</p>
      </div>
    </form>
  );
}
