"use client";

import dynamic from "next/dynamic";
import { useState } from "react";
import buttons from "@/components/Button.module.css";
import { PlayIcon } from "@/components/icons";
import type { PlayerMeditation } from "@/components/meditation/MeditationPlayer";
import page from "@/components/meditation/SpacePage.module.css";
import styles from "./FreeTrial.module.css";

// The player is only downloaded when the visitor chooses to listen (keeps the landing light).
const MeditationPlayer = dynamic(() => import("@/components/meditation/MeditationPlayer").then((m) => m.MeditationPlayer), {
  ssr: false,
  loading: () => <p className={styles.loading}>Preparando tu espacio…</p>,
});

/**
 * "Tu primera experiencia gratuita" (PDF, page 5): listen without card or sign-up, in the same
 * space design as Mi espacio (Hellen's scene, night colours), so it looks the same after buying.
 */
export function FreeTrial({
  meditation,
  scene,
  description,
  sounds,
}: {
  meditation: PlayerMeditation;
  scene?: string;
  description: string;
  sounds: { id: string; name: string; locked?: boolean }[];
}) {
  const [open, setOpen] = useState(false);
  return (
    <div className={`night-colors ${styles.card}`} style={{ ["--sage" as string]: meditation.a }}>
      {open ? (
        <div className={page.space}>
          <MeditationPlayer
            variant="space"
            scene={scene}
            meditation={meditation}
            sounds={sounds}
            trackProgress={false}
            endCta={{ href: "#planes", label: "Desbloquea todas las meditaciones" }}
            info={
              <>
                <span className={page.eyebrow}>Tu primera experiencia gratuita</span>
                <h3 className={page.name}>{meditation.n}</h3>
                <span className={page.dur}>{Math.round(meditation.end / 60)} minutos · gratis</span>
                <p>{description}</p>
              </>
            }
          />
        </div>
      ) : (
        <div
          className={styles.cover}
          style={{ background: `linear-gradient(165deg, rgb(${meditation.top.join(",")}), rgb(${meditation.bot.join(",")}))` }}
        >
          <span className={styles.eyebrow}>Tu primera experiencia gratuita</span>
          <h3>{meditation.n}</h3>
          <p className={styles.meta}>Meditación guiada · {Math.round(meditation.end / 60)} min · sin registro ni tarjeta</p>
          <button type="button" className={`${buttons.primary} ${styles.listen}`} onClick={() => setOpen(true)}>
            <PlayIcon /> Escuchar gratis
          </button>
        </div>
      )}
      <a className={`${buttons.outline} ${styles.unlock}`} href="#planes">
        Desbloquea todas las meditaciones
      </a>
    </div>
  );
}
