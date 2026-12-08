"use client";

import Link from "next/link";
import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { LockIcon } from "@/components/icons";
import { NightSky } from "./NightSky";
import styles from "./MeditationSpace.module.css";

export interface SpaceRow {
  id: string;
  title: string;
  /** "19 min · Soltar lo que pesa" */
  meta: string;
  /** Accent of the play button. */
  accent: string;
  href: string;
  locked: boolean;
  /** Listened to the end at least once. */
  done: boolean;
}

export interface SpaceGroup {
  title: string;
  sub: string;
  color: string;
  glow: string;
  rows: SpaceRow[];
}

type View = "med" | "resp";
const KEY = "sch-espacio-vista";

const Play = () => (
  <svg viewBox="0 0 10 12" aria-hidden="true">
    <path d="M0 0L10 6L0 12Z" fill="currentColor" />
  </svg>
);

/**
 * "Espacio para meditar" — Hellen's design (2026-12-08): night sky, moon, every meditation
 * grouped by its space, and a Meditar / Respirar switch. The Respirar view shows `breathing`
 * until Hellen's own breathing design arrives.
 */
export function MeditationSpace({ groups, breathing }: { groups: SpaceGroup[]; breathing: ReactNode }) {
  const [view, setView] = useState<View>("med");

  // Links to #respiraciones (header, old tabs) and the last choice open the right view.
  useEffect(() => {
    const fromHash = () => {
      if (window.location.hash !== "#respiraciones") return false;
      setView("resp");
      requestAnimationFrame(() => document.getElementById("respiraciones")?.scrollIntoView());
      return true;
    };
    if (!fromHash()) {
      try {
        if (localStorage.getItem(KEY) === "resp") setView("resp");
      } catch {}
    }
    window.addEventListener("hashchange", fromHash);
    return () => window.removeEventListener("hashchange", fromHash);
  }, []);

  const choose = (v: View) => {
    setView(v);
    try {
      localStorage.setItem(KEY, v);
    } catch {}
  };

  return (
    <div className={styles.space}>
      <NightSky className={styles.sky} />
      <nav className={styles.menu} aria-label="Meditar o respirar">
        <button type="button" aria-pressed={view === "med"} onClick={() => choose("med")}>
          Meditar
        </button>
        <button type="button" aria-pressed={view === "resp"} onClick={() => choose("resp")}>
          Respirar
        </button>
      </nav>

      <div className={styles.home} hidden={view !== "med"}>
        <div className={styles.moon} aria-hidden="true" />
        <h2 id="meditaciones-titulo" className={styles.title}>
          Espacio <em>para meditar</em>
        </h2>
        <p className={styles.hsub}>Elige el espacio que tu corazón necesita hoy</p>
        {groups.map((g, i) => (
          <section
            key={g.title}
            className={styles.grp}
            style={{ "--c": g.color, "--g": g.glow, animationDelay: `${i * 0.12}s` } as CSSProperties}
            aria-labelledby={`espacio-${i}`}
          >
            <div className={styles.sh}>
              <span className={styles.orb} aria-hidden="true" />
              <span>
                <b id={`espacio-${i}`}>{g.title}</b>
                <i>{g.sub}</i>
              </span>
              <span className={styles.k} aria-label={`${g.rows.length} meditaciones`}>
                {g.rows.length}
              </span>
            </div>
            {g.rows.map((r) => (
              <Link key={r.id} className={styles.row} href={r.href} style={{ "--a": r.accent } as CSSProperties}>
                <span className={styles.tx}>
                  <span className={styles.n}>{r.title}</span>
                  <span className={styles.m}>
                    {r.meta}
                    {r.done ? <span className={styles.done}> · Escuchada</span> : null}
                    {r.locked ? <span className="visually-hidden"> · con tu plan</span> : null}
                  </span>
                </span>
                <span className={styles.pl} aria-hidden="true">
                  {r.locked ? <LockIcon size={14} /> : <Play />}
                </span>
              </Link>
            ))}
          </section>
        ))}
        <p className={styles.foot}>Respira. Ya estás aquí.</p>
      </div>

      <div id="respiraciones" className={styles.resp} hidden={view !== "resp"}>
        {breathing}
      </div>
    </div>
  );
}
