"use client";

import { useEffect, useRef, useState } from "react";
import { PlayIcon } from "@/components/icons";
import { usePlaybackLock } from "@/lib/use-playback-lock";
import styles from "./SoundsPlayer.module.css";

export interface SoundItem {
  id: string;
  name: string;
  kind: "music" | "nature";
}

const TIMERS = [0, 15, 30, 60] as const;

/**
 * One calm sound at a time, looping, with volume and a sleep timer that fades out.
 * Audio comes from the protected media route (short-lived signed URL).
 */
export function SoundsPlayer({ sounds }: { sounds: SoundItem[] }) {
  const audio = useRef<HTMLAudioElement | null>(null);
  const [current, setCurrent] = useState<string | null>(null);
  const [playing, setPlaying] = useState(false);
  const [volume, setVolume] = useState(0.7);
  const [timer, setTimer] = useState<(typeof TIMERS)[number]>(0);
  const [endsAt, setEndsAt] = useState<number | null>(null);
  const [error, setError] = useState(false);

  usePlaybackLock(playing, () => audio.current?.pause());

  useEffect(() => {
    if (audio.current) audio.current.volume = volume;
  }, [volume]);

  // Sleep timer: fade out over the last 20 seconds, then stop.
  useEffect(() => {
    if (!endsAt || !playing) return;
    const id = setInterval(() => {
      const left = endsAt - Date.now();
      const el = audio.current;
      if (!el) return;
      if (left <= 0) {
        el.pause();
        el.volume = volume;
        setEndsAt(null);
      } else if (left < 20_000) el.volume = volume * (left / 20_000);
    }, 500);
    return () => clearInterval(id);
  }, [endsAt, playing, volume]);

  useEffect(() => () => audio.current?.pause(), []);

  async function toggle(id: string) {
    setError(false);
    if (!audio.current) {
      audio.current = new Audio();
      audio.current.loop = true;
      audio.current.addEventListener("play", () => setPlaying(true));
      audio.current.addEventListener("pause", () => setPlaying(false));
      audio.current.addEventListener("error", () => {
        setPlaying(false);
        setError(true);
      });
    }
    const el = audio.current;
    if (current === id) {
      if (el.paused) await el.play().catch(() => setError(true));
      else el.pause();
      return;
    }
    el.src = `/api/media/meditaciones/fondo/${id}`;
    el.volume = volume;
    setCurrent(id);
    await el.play().catch(() => setError(true));
    if (timer) setEndsAt(Date.now() + timer * 60_000);
  }

  function chooseTimer(t: (typeof TIMERS)[number]) {
    setTimer(t);
    setEndsAt(t && playing ? Date.now() + t * 60_000 : null);
  }

  const groups: { title: string; kind: SoundItem["kind"] }[] = [
    { title: "Naturaleza y ambientes", kind: "nature" },
    { title: "Música suave", kind: "music" },
  ];

  return (
    <div className={styles.wrap}>
      <div className={styles.controls} role="group" aria-label="Ajustes del sonido">
        <label className={styles.volume}>
          Volumen
          <input type="range" min={0} max={1} step={0.05} value={volume} onChange={(e) => setVolume(Number(e.target.value))} />
        </label>
        <div className={styles.timers} role="radiogroup" aria-label="Apagar solo">
          <span>Apagar solo:</span>
          {TIMERS.map((t) => (
            <button key={t} type="button" role="radio" aria-checked={timer === t} className={styles.timer} onClick={() => chooseTimer(t)}>
              {t ? `${t} min` : "No"}
            </button>
          ))}
        </div>
      </div>
      {error ? (
        <p className={styles.error} role="alert">
          No se pudo reproducir el sonido. Revisa tu conexión e inténtalo de nuevo.
        </p>
      ) : null}
      {groups.map((g) => (
        <section key={g.kind} aria-label={g.title}>
          <h2 className={styles.groupTitle}>{g.title}</h2>
          <ul className={styles.list}>
            {sounds
              .filter((s) => s.kind === g.kind)
              .map((s) => {
                const on = current === s.id && playing;
                return (
                  <li key={s.id}>
                    <button type="button" className={styles.sound} aria-pressed={on} onClick={() => toggle(s.id)}>
                      <span className={styles.icon} aria-hidden="true">
                        {on ? <span className={styles.pause} /> : <PlayIcon size={16} />}
                      </span>
                      <span className={styles.name}>{s.name}</span>
                      {on ? <span className={styles.now}>Sonando</span> : null}
                    </button>
                  </li>
                );
              })}
          </ul>
        </section>
      ))}
    </div>
  );
}
