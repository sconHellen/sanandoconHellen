import Link from "next/link";
import { BREATHINGS, FREE_BREATHING_ID } from "@/content/breathing";
import { MEDITATIONS, MEDITATION_GROUP_LIST, minutesOf } from "@/content/meditations";
import { BREATHING_SPACE, SPACES } from "@/content/spaces";
import styles from "./NeedsSection.module.css";

/**
 * "¿Qué necesitas hoy?" on a night sky (Hellen's proposal of 2026-12-08). Each space shows the
 * length of every meditation inside: the free one by name, the rest blurred until there is a plan.
 */

// Icon and glow of each space, in SPACES order (from the proposal).
const LOOK: Record<string, { glow: string; icon: string }> = {
  "dormir-mejor": { glow: "#b9b2f5", icon: "M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z" },
  "calmar-mi-ansiedad": { glow: "#9fd8e6", icon: "M3 12c3-4 6-4 9 0s6 4 9 0M3 17c3-4 6-4 9 0s6 4 9 0" },
  "sanar-mis-emociones": { glow: "#f3b6cf", icon: "M12 20s-7-4.5-7-10a4 4 0 0 1 7-2.5A4 4 0 0 1 19 10c0 5.5-7 10-7 10z" },
  "manifestar-mis-suenos": { glow: "#ffd36e", icon: "M12 3l2.6 5.6 6.1.7-4.5 4.2 1.2 6L12 16.6 6.6 19.5l1.2-6L3.3 9.3l6.1-.7z" },
  "empezar-bien-mi-dia": {
    glow: "#ffc59a",
    icon: "M12 4v2M12 18v2M4 12h2M18 12h2M6.3 6.3l1.4 1.4M16.3 16.3l1.4 1.4M6.3 17.7l1.4-1.4M16.3 7.7l1.4-1.4M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z",
  },
  "conexion-espiritual": { glow: "#d8c3ff", icon: "M12 3v4M12 17v4M3 12h4M17 12h4M12 8l1.5 2.5L16 12l-2.5 1.5L12 16l-1.5-2.5L8 12l2.5-1.5z" },
};

// Widths of the blurred placeholders, so locked titles do not all look the same.
const WIDTHS = ["78%", "64%", "86%", "70%", "58%"];

/** The space's meditations, the free ones first (chosen in the panel, Admin › Gratis). */
function rowsOf(group: string, free: readonly string[]) {
  const ids = (MEDITATION_GROUP_LIST.find((g) => g.title === group)?.items ?? []).filter((id) => MEDITATIONS[id]);
  const ordered = [...ids.filter((id) => free.includes(id)), ...ids.filter((id) => !free.includes(id))];
  return ordered.map((id) => ({ id, title: MEDITATIONS[id]!.n, minutes: minutesOf(MEDITATIONS[id]!), free: free.includes(id) }));
}

export function NeedsSection({ free }: { free: readonly string[] }) {
  return (
    <section id="que-necesitas" className={styles.sky} aria-labelledby="necesitas-titulo">
      <div className={styles.inner}>
        <div className={styles.head}>
          <span className={styles.eyebrow}>Explorar</span>
          <h2 id="necesitas-titulo">¿Qué necesitas hoy?</h2>
          <p>Elige un espacio y mira lo que te espera adentro. Empieza con una meditación y una respiración gratuitas, sin registro.</p>
        </div>

        <SpacesGrid free={free} />
      </div>
    </section>
  );
}

/**
 * The six spaces and the breathing space. `locked` (Mi espacio of someone who only bought a
 * personalised meditation, Hellen 2026-12-11): everything behind a padlock, leading to the plans.
 */
export function SpacesGrid({ free = [], locked = false, lockedHref = "/#planes" }: { free?: readonly string[]; locked?: boolean; lockedHref?: string }) {
  const freeBreathing = BREATHINGS.find((b) => b.id === FREE_BREATHING_ID);
  return (
    <div className={styles.spaces}>
      <ul className={styles.grid}>
        {SPACES.map((s) => {
          const look = LOOK[s.slug] ?? { glow: "#d8c3ff", icon: "" };
          const rows = rowsOf(s.group, locked ? [] : free);
          const freeCount = rows.filter((r) => r.free).length;
          return (
            <li key={s.slug}>
              <Link className={styles.card} href={locked ? lockedHref : `/espacios/${s.slug}`} style={{ "--glow": look.glow } as React.CSSProperties}>
                <div className={styles.top}>
                  <span className={styles.badge} aria-hidden="true">
                    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                      <path d={look.icon} />
                    </svg>
                  </span>
                  <div className={styles.names}>
                    <h3>{s.need}</h3>
                    <span>{s.line}</span>
                  </div>
                </div>
                <span className={styles.rows}>
                  {rows.map((r, k) => (
                    <span key={r.id} className={styles.row}>
                      {r.free ? (
                        <>
                          <svg className={styles.play} width="16" height="16" viewBox="0 0 24 24" fill="none" strokeWidth="2" aria-hidden="true">
                            <path d="M8 5v14l11-7z" />
                          </svg>
                          <span className={styles.title}>{r.title}</span>
                          <span className={styles.free}>Gratis</span>
                        </>
                      ) : (
                        <>
                          <svg className={styles.lock} width="16" height="16" viewBox="0 0 24 24" fill="none" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                            <rect x="5" y="11" width="14" height="9" rx="2" />
                            <path d="M8 11V8a4 4 0 0 1 8 0v3" />
                          </svg>
                          <span className={styles.title}>
                            <span className={styles.blur} style={{ width: WIDTHS[k % WIDTHS.length] }} aria-hidden="true" />
                            <span className="visually-hidden">Meditación incluida en el plan</span>
                          </span>
                        </>
                      )}
                      <span className={styles.min}>{r.minutes} min</span>
                    </span>
                  ))}
                </span>
                <span className={styles.foot}>
                  <span className={styles.count}>
                    {`${rows.length} ${rows.length === 1 ? "meditación" : "meditaciones"} · ${freeCount ? `${freeCount} gratis` : "con tu plan"}`}
                  </span>
                  <span className={styles.cta}>{locked ? "Con un plan →" : "Entrar al espacio →"}</span>
                </span>
              </Link>
            </li>
          );
        })}
      </ul>

      <Link className={`${styles.card} ${styles.breath}`} href={locked ? lockedHref : `/espacios/${BREATHING_SPACE.slug}`}>
        <span className={styles.ring} aria-hidden="true">
          <span className={styles.orb}>Inhala</span>
        </span>
        <div className={styles.breathText}>
          <span className={styles.eyebrow}>Espacio para respirar</span>
          <h3>{BREATHINGS.length} respiraciones guiadas, con una bolita que respira contigo</h3>
          <span className={styles.chips}>
            {locked ? (
              <span className={styles.chip}>{freeBreathing?.n ?? "Respiración cuadrada"}</span>
            ) : (
              <span className={styles.chipFree}>{freeBreathing?.n ?? "Respiración cuadrada"} · Gratis</span>
            )}
            <span className={styles.chip}>Para calmarte</span>
            <span className={styles.chip}>Para dormir</span>
            <span className={styles.chip}>Para tener energía</span>
            <span className={styles.chip}>+ {BREATHINGS.length - 1} más</span>
          </span>
        </div>
        <span className={styles.breathCta}>{locked ? "Con un plan →" : "Respirar ahora →"}</span>
      </Link>
    </div>
  );
}
