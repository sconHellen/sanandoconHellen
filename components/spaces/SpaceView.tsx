"use client";

import { useEffect, useState } from "react";
import buttons from "@/components/Button.module.css";
import { LockIcon, PlayIcon } from "@/components/icons";
import { MeditationPlayer, type PlayerMeditation } from "@/components/meditation/MeditationPlayer";
import { SubscribeNotice } from "@/components/subscribe/SubscribeNotice";
import styles from "./SpaceView.module.css";

export interface SpaceMeditation extends PlayerMeditation {
  p: string;
  description: string;
  ben: string[];
  dato: string;
  free: boolean;
}

/**
 * A space (Hellen's "espacio"): the player on top, the meditation's details beside it and the
 * list of the space's meditations below. Without a plan only the free sample plays, with its
 * suggested music; everything else shows a lock and the way to the plans.
 */
export function SpaceView({
  meditations,
  initialId,
  hasPlan,
  sounds,
  progress,
  watermark,
  trackProgress,
}: {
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

  const sky = { background: `linear-gradient(165deg, rgb(${m.top.join(",")}), rgb(${m.bot.join(",")}))`, color: m.a };

  return (
    <div className={styles.space}>
      <SubscribeNotice open={notice} onClose={() => setNotice(false)} what="Esta meditación" />
      <div className={styles.main}>
        {open ? (
          <MeditationPlayer
            key={m.id}
            meditation={m}
            sounds={sounds.map((s) => ({ ...s, locked: !hasPlan && s.id !== m.sug }))}
            startAt={progress[m.id]}
            watermark={watermark}
            trackProgress={trackProgress}
            endCta={hasPlan ? undefined : { href: "/#planes", label: "Desbloquea todas las meditaciones" }}
          />
        ) : (
          <div className={styles.lockedStage} style={sky}>
            <LockIcon size={36} />
            <p className={styles.lockedTitle}>{m.n}</p>
            <p>Esta meditación se abre con cualquiera de los planes, junto con todas las demás.</p>
            <a className={buttons.primary} href="/#planes">
              Ver los planes
            </a>
          </div>
        )}
      </div>

      <aside className={styles.details} aria-label="Sobre esta meditación">
        <span className="eyebrow">{m.group}</span>
        <h2>{m.n}</h2>
        <p className={styles.meta}>
          {Math.round(m.end / 60)} minutos · {m.p}
        </p>
        <p>{m.description}</p>
        {m.ben.length ? (
          <div className={styles.block}>
            <b>Lo que te puede regalar</b>
            <ul>
              {m.ben.map((b) => (
                <li key={b}>{b}</li>
              ))}
            </ul>
          </div>
        ) : null}
        {m.dato ? (
          <div className={styles.block}>
            <b>Un dato curioso</b>
            <p>{m.dato}</p>
          </div>
        ) : null}
      </aside>

      <section className={styles.listWrap} aria-labelledby="lista-espacio">
        <h2 id="lista-espacio">{m.group}</h2>
        <p className={styles.meta}>Todas con la voz de Hellen. Cada semana se suman nuevas.</p>
        <ul className={styles.list}>
          {meditations.map((x) => {
            const can = hasPlan || x.free;
            return (
              <li key={x.id}>
                <button type="button" className={styles.item} aria-current={x.id === m.id ? "true" : undefined} onClick={() => (setId(x.id), setNotice(!can))}>
                  <span className={styles.itemText}>
                    <b>{x.n}</b>
                    <span>
                      {Math.round(x.end / 60)} min · {x.p}
                    </span>
                  </span>
                  {x.free && !hasPlan ? <span className={styles.badge}>Gratis</span> : null}
                  <span className={styles.icon} aria-label={can ? "Escuchar" : "Con un plan"} role="img" style={{ background: x.a }}>
                    {can ? <PlayIcon size={14} /> : <LockIcon size={14} />}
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
    </div>
  );
}
