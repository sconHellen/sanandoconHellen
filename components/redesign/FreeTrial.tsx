"use client";

import dynamic from "next/dynamic";
import { useState } from "react";
import buttons from "@/components/Button.module.css";
import { PlayIcon } from "@/components/icons";
import type { PlayerMeditation } from "@/components/meditation/MeditationPlayer";
import styles from "./FreeTrial.module.css";

// The player is only downloaded when the visitor chooses to listen (keeps the landing light).
const MeditationPlayer = dynamic(() => import("@/components/meditation/MeditationPlayer").then((m) => m.MeditationPlayer), {
  ssr: false,
  loading: () => <p className={styles.loading}>Preparando tu espacio…</p>,
});

/** "Tu primera experiencia gratuita" (PDF, page 5): listen without card or sign-up. */
export function FreeTrial({ meditation }: { meditation: PlayerMeditation }) {
  const [open, setOpen] = useState(false);
  return (
    <div className={styles.card}>
      <div className={styles.head}>
        <span className="eyebrow">Tu primera experiencia gratuita</span>
        <h3>{meditation.n}</h3>
        <p className={styles.meta}>Meditación guiada · {Math.round(meditation.end / 60)} min · sin registro ni tarjeta</p>
      </div>
      {open ? (
        <MeditationPlayer
          meditation={meditation}
          sounds={[]}
          trackProgress={false}
          endCta={{ href: "#planes", label: "Desbloquea todas las meditaciones" }}
        />
      ) : (
        <button type="button" className={`${buttons.primary} ${styles.listen}`} onClick={() => setOpen(true)}>
          <PlayIcon /> Escuchar gratis
        </button>
      )}
      <a className={`${buttons.outline} ${styles.unlock}`} href="#planes">
        Desbloquea todas las meditaciones
      </a>
    </div>
  );
}
