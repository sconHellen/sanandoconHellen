"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import buttons from "@/components/Button.module.css";
import { LockIcon } from "@/components/icons";
import { MeditationPlayer, type PlayerMeditation } from "@/components/meditation/MeditationPlayer";
import page from "@/components/meditation/SpacePage.module.css";
import { SubscribeNotice } from "@/components/subscribe/SubscribeNotice";
import styles from "./SpaceView.module.css";

export interface SpaceMeditation extends PlayerMeditation {
  p: string;
  description: string;
  ben: string[];
  dato: string;
  free: boolean;
  /** Hellen's animated scene (only sent for meditations this visitor may open). */
  scene?: string;
}

/**
 * A public space, in the same design as Mi espacio (Hellen's space design, 2026-12-08): her
 * scene and the player, the meditation's details beside the controls and the space's list
 * below. Without a plan only the free sample plays; the rest shows a lock and the way to the plans.
 */
export function SpaceView({
  title,
  line,
  meditations,
  initialId,
  hasPlan,
  sounds,
  progress,
  watermark,
  trackProgress,
}: {
  title: string;
  line: string;
  meditations: SpaceMeditation[];
  initialId: string;
  hasPlan: boolean;
  sounds: { id: string; name: string }[];
  progress: Record<string, number>;
  watermark?: string;
  trackProgress: boolean;
}) {
  const [id, setId] = useState(initialId);
  const [notice, setNotice] = useState(false);
  const m = meditations.find((x) => x.id === id) ?? meditations[0]!;
  const open = hasPlan || m.free;

  // Deep links (?m=<id>) for YouTube descriptions and shares.
  useEffect(() => {
    const url = new URL(window.location.href);
    url.searchParams.set("m", m.id);
    window.history.replaceState(null, "", url);
  }, [m.id]);

  const info = (
    <>
      <span className={page.eyebrow}>{m.group}</span>
      <h2 className={page.name}>{m.n}</h2>
      <span className={page.dur}>
        {Math.round(m.end / 60)} minutos{m.free && !hasPlan ? " · gratis" : ""}
      </span>
      <p>{m.description}</p>
      {m.ben.length ? (
        <div className={page.about}>
          <h3>Lo que te puede regalar</h3>
          <ul>
            {m.ben.map((b) => (
              <li key={b}>{b}</li>
            ))}
          </ul>
        </div>
      ) : null}
      {m.dato ? (
        <div className={page.about}>
          <h3>Un dato curioso</h3>
          <p>{m.dato}</p>
        </div>
      ) : null}
    </>
  );

  return (
    <div className={page.space} style={{ ["--sage" as string]: m.a }}>
      <SubscribeNotice open={notice} onClose={() => setNotice(false)} what="Esta meditación" />
      <header className={page.head}>
        <Link className={page.back} href="/#que-necesitas">
          ← ¿Qué necesitas hoy?
        </Link>
        <h1>
          <em>{title}</em>
        </h1>
        <p className={page.sub}>
          {line}{" "}
          {hasPlan
            ? "Todas abiertas con tu plan."
            : meditations.some((x) => x.free)
              ? "Empieza con la meditación gratuita, sin registro."
              : "Se abren con cualquiera de los planes."}
        </p>
      </header>

      {open ? (
        <MeditationPlayer
          key={m.id}
          variant="space"
          scene={m.scene}
          meditation={m}
          sounds={sounds.map((s) => ({ ...s, locked: !hasPlan && s.id !== m.sug }))}
          startAt={progress[m.id]}
          watermark={watermark}
          trackProgress={trackProgress}
          endCta={hasPlan ? undefined : { href: "/#planes", label: "Desbloquea todas las meditaciones" }}
          info={info}
        />
      ) : (
        <div className={styles.lockedStage} style={{ background: `linear-gradient(165deg, rgb(${m.top.join(",")}), rgb(${m.bot.join(",")}))`, color: m.a }}>
          <LockIcon size={36} />
          <p className={styles.lockedTitle}>{m.n}</p>
          <p>Esta meditación se abre con cualquiera de los planes, junto con todas las demás.</p>
          <a className={buttons.primary} href="/#planes">
            Ver los planes
          </a>
        </div>
      )}

      <section className={page.lib} aria-labelledby="lista-espacio">
        <h2 id="lista-espacio">{m.group}</h2>
        <p className={page.sub}>Todas con la voz de Hellen. Cada mes se suman nuevas.</p>
        <ul>
          {meditations.map((x) => {
            const can = hasPlan || x.free;
            return (
              <li key={x.id}>
                <button
                  type="button"
                  className={`${page.card} ${styles.item}`}
                  aria-current={x.id === m.id ? "true" : undefined}
                  style={{ ["--c" as string]: x.a, ["--t" as string]: `rgb(${x.bot.join(",")})` }}
                  onClick={() => (setId(x.id), setNotice(!can))}
                >
                  <span className={page.tx}>
                    <span className={page.n}>{x.n}</span>
                    <span className={page.m}>
                      {Math.round(x.end / 60)} min · {x.p}
                    </span>
                  </span>
                  {x.free && !hasPlan ? <span className={styles.badge}>Gratis</span> : null}
                  <span className={page.pl} role="img" aria-label={can ? "Escuchar" : "Con un plan"}>
                    {can ? (
                      <svg viewBox="0 0 10 12" aria-hidden="true">
                        <path d="M0 0L10 6L0 12Z" fill="currentColor" />
                      </svg>
                    ) : (
                      <LockIcon size={14} />
                    )}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
        {hasPlan ? null : (
          <a className={`${buttons.primary} ${styles.unlock}`} href="/#planes">
            Desbloquea todas las meditaciones
          </a>
        )}
      </section>

      <p className={page.note}>Las meditaciones acompañan tu bienestar, pero no sustituyen la atención médica o psicológica.</p>
    </div>
  );
}
