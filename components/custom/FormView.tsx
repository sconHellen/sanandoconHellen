import { FORM_SECTIONS, type Answers, type Field } from "@/lib/custom-meditation/form";
import styles from "./CustomForm.module.css";

/**
 * A sent personalised-meditation form, read-only, with the same design as the form itself
 * (Hellen, 2026-12-10): the chosen chips lit, the others faded, nothing can be changed.
 * Used in Mi espacio and in the admin panel. No ids, so several can share a page.
 */
/** `night`: paint the night background (for light pages such as the admin panel). */
export function FormView({ answers, note, night }: { answers: Answers; note?: string; night?: boolean }) {
  const value = (id: string) => answers[id];
  const field = (f: Field) => {
    const v = value(f.id);
    if (f.kind === "text" || f.kind === "area") {
      const text = typeof v === "string" ? v : "";
      return (
        <div key={f.id} className={styles.q}>
          <span>{f.label}</span>
          <div className={`${styles.answer} ${text ? "" : styles.empty}`}>{text || "Sin respuesta"}</div>
        </div>
      );
    }
    if (f.kind === "choice") {
      const picked = Array.isArray(v) ? v : typeof v === "string" ? [v] : [];
      return (
        <fieldset key={f.id} className={styles.q} disabled>
          <legend>{f.label}</legend>
          <div className={styles.chips}>
            {f.options.map((o) => (
              <label key={o} className={styles.chip}>
                <input type={f.multi ? "checkbox" : "radio"} checked={picked.includes(o)} readOnly disabled />
                {o}
              </label>
            ))}
          </div>
        </fieldset>
      );
    }
    // The two consent boxes: ticked to be able to send the form.
    return (
      <label key={f.id} className={`${styles.q} ${styles.check}`}>
        <input type="checkbox" checked readOnly disabled />
        <span>{f.label}</span>
      </label>
    );
  };
  return (
    <div className={`${styles.form} ${styles.locked} ${night ? styles.night : ""}`}>
      <span className={styles.lockedNote}>
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <rect x="4" y="11" width="16" height="10" rx="2" />
          <path d="M8 11V7a4 4 0 0 1 8 0v4" />
        </svg>
        {note ?? "Formulario enviado · solo lectura"}
      </span>
      {FORM_SECTIONS.map((s) => (
        <section key={s.n} className={styles.section} aria-label={`${s.n}. ${s.title}`}>
          <div className={styles.sectionHead}>
            <span className={styles.num} aria-hidden="true">
              {s.n}
            </span>
            <div>
              <h4 className={styles.sectionTitle}>{s.title}</h4>
              <span className={styles.sub}>{s.sub}</span>
            </div>
          </div>
          {s.fields.map(field)}
        </section>
      ))}
    </div>
  );
}
