"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  BREATHINGS,
  FREE_BREATHING_ID,
  FREE_SONG_ID,
  SONGS,
  SUGGESTED,
  paletteOf,
  songsFor,
  type Breathing,
} from "@/content/breathing";
import { canPractise, type ViewerAccess } from "@/lib/media/breathing-assets";
import { usePlaybackLock } from "@/lib/use-playback-lock";
import { LANDING } from "@/config/landing";
import { BreathingEngine, fmt, type Guide, type RunState } from "@/lib/breathing/engine";
import { SubscribeNotice } from "@/components/subscribe/SubscribeNotice";
import { PracticeNotice, type NoticeContent } from "@/components/practice/PracticeNotice";
import { NOTICE_TEXT, breathingNotice, hideKey } from "@/lib/practice/notices";
import { GIFT_EVENT } from "@/lib/landing-events";
import styles from "./BreathingPlayer.module.css";

const store = {
  get(k: string) {
    try {
      return window.localStorage.getItem(k);
    } catch {
      return null;
    }
  },
  set(k: string, v: string) {
    try {
      window.localStorage.setItem(k, v);
    } catch {
      /* private mode */
    }
  },
};

const byId = (id: string | null): Breathing => BREATHINGS.find((b) => b.id === id) ?? BREATHINGS[0]!;

/**
 * "Espacio para respirar": Hellen's breathing player, same layout and behaviour as the
 * reference (stage, info, controls), rendered with the project's identity. It opens one
 * technique inside the catalogue dialog; `onLeave` closes the dialog when the visitor
 * follows a "gift" or "plan" link.
 *
 * `space` is Hellen's "Espacio para respirar" page as she designed it (2026-12-08): the glowing
 * title, the player on the night sky and the 22 techniques below, chosen in place.
 */
export function BreathingPlayer({
  initialAccess,
  breathingId,
  onLeave,
  space = false,
  plansHref,
  titleAs = "h2",
}: {
  initialAccess: ViewerAccess;
  breathingId: string;
  onLeave?: () => void;
  space?: boolean;
  /** Where "see the plans" leads (members: their own plan section). */
  plansHref?: string;
  /** Heading level of the space title (h1 when it is the page's own title). */
  titleAs?: "h1" | "h2";
}) {
  const Title = titleAs;
  const [access, setAccess] = useState(initialAccess);
  const [cur, setCur] = useState<Breathing>(byId(breathingId));
  const [mins, setMins] = useState(5);
  const [guide, setGuide] = useState<Guide>("voz");
  const [introOn, setIntroOn] = useState(true);
  const [countAloud, setCountAloud] = useState(false);
  const [bgChoice, setBgChoice] = useState(SUGGESTED[byId(breathingId).id]!);
  const [volume, setVolume] = useState(0.5);
  const [runState, setRunState] = useState<RunState>("idle");
  const [skippable, setSkippable] = useState(false);
  const [notice, setNotice] = useState(false);
  const [care, setCare] = useState<NoticeContent | null>(null);

  const playerRef = useRef<HTMLElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const leftRef = useRef<HTMLSpanElement>(null);
  const roundsRef = useRef<HTMLSpanElement>(null);
  const phaseRef = useRef<HTMLSpanElement>(null);
  const countRef = useRef<HTMLSpanElement>(null);
  const sideRef = useRef<HTMLSpanElement>(null);
  const engineRef = useRef<BreathingEngine | null>(null);
  const settings = useRef({ mins, guide, introOn, countAloud, bgChoice, volume });
  settings.current = { mins, guide, introOn, countAloud, bgChoice, volume };

  const songAllowed = useCallback((id: string) => access.breathing || (access.gift && id === FREE_SONG_ID), [access]);

  // Engine lifecycle + stored preferences.
  useEffect(() => {
    const engine = new BreathingEngine(
      {
        canvas: canvasRef.current!,
        left: leftRef.current!,
        rounds: roundsRef.current!,
        phase: phaseRef.current!,
        count: countRef.current!,
        side: sideRef.current!,
      },
      () => settings.current,
      { onRunState: setRunState, onIntroSkippable: setSkippable, onError: () => undefined },
    );
    engineRef.current = engine;
    if (store.get("num") === "on") setCountAloud(true);
    if (store.get("intro") === "off") setIntroOn(false);
    // Hellen's space reopens the last technique practised.
    const initial = byId(space ? (store.get("resp") ?? breathingId) : breathingId);
    setCur(initial);
    setBgChoice(SUGGESTED[initial.id] ?? "rio");
    engine.select(initial);
    engine.ambient();
    return () => engine.destroy();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Keep the suggested song valid when access changes (e.g. after the gift form).
  useEffect(() => {
    setBgChoice((c) => (c === "off" || songAllowed(c) ? c : "off"));
    const sug = SUGGESTED[cur.id] ?? "rio";
    if (songAllowed(sug)) setBgChoice((c) => (c === "off" ? sug : c));
  }, [songAllowed, cur.id]);

  // Gift unlocked elsewhere on the page.
  useEffect(() => {
    const onGift = () => setAccess((a) => ({ ...a, gift: true }));
    window.addEventListener(GIFT_EVENT, onGift);
    return () => window.removeEventListener(GIFT_EVENT, onGift);
  }, []);

  // Live background changes while a session runs.
  useEffect(() => {
    if (runState === "running" || runState === "paused") void engineRef.current?.playBackground();
  }, [bgChoice]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => engineRef.current?.setVolume(), [volume]);
  useEffect(() => engineRef.current?.setMinutes(mins), [mins]);

  const palette = paletteOf(cur);
  const practisable = canPractise(cur.id, access);
  const songs = useMemo(() => songsFor(cur), [cur]);
  const sug = SUGGESTED[cur.id] ?? "rio";
  const activating = songs.some((s) => s.energia);
  const sugName = (SONGS.find((s) => s.id === sug) ?? SONGS[0]!).n;
  const running = runState === "running" || runState === "paused";
  // One playback per account: if another device starts playing, pause here.
  usePlaybackLock(runState === "running", () => {
    if (engineRef.current && runState === "running") engineRef.current.togglePause();
  });

  const onGo = () => {
    if (!practisable) return;
    if (running) return engineRef.current?.togglePause();
    // A care notice first (Hellen, 2026-12-10): always for intense ones, the gentle one until hidden.
    const kind = breathingNotice(cur);
    if (kind === "intense") {
      return setCare({ eyebrow: "Respiración intensa o con retención", title: "Antes de esta práctica", text: NOTICE_TEXT.intense, healthLink: true, confirm: "Entiendo, empezar", softer: true });
    }
    if (store.get(hideKey(cur.id)) !== "1") {
      return setCare({ eyebrow: "Respiración", title: cur.n, text: NOTICE_TEXT.gentle, icon: "🌬️", hideable: true, confirm: "▶ Empezar" });
    }
    void engineRef.current?.start();
  };

  const startAfterNotice = (hide: boolean) => {
    if (hide) store.set(hideKey(cur.id), "1");
    setCare(null);
    void engineRef.current?.start();
  };

  // Space: another technique from the list, in the same player.
  const choose = (b: Breathing) => {
    engineRef.current?.select(b);
    setCur(b);
    const s = SUGGESTED[b.id] ?? "rio";
    setBgChoice(songAllowed(s) ? s : "off");
    store.set("resp", b.id);
    if (!canPractise(b.id, access)) setNotice(true); // public space: remind it comes with a plan
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    playerRef.current?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
  };

  const chip = (pressed: boolean, onClick: () => void, label: string) => (
    <button type="button" className={styles.chip} aria-pressed={pressed} onClick={onClick}>
      {label}
    </button>
  );

  return (
    <div className={styles.wrap} data-space={space ? "" : undefined} style={{ ["--sage" as string]: palette.a }}>
      <PracticeNotice content={care} onConfirm={startAfterNotice} onClose={() => setCare(null)} />
      <SubscribeNotice open={notice} onClose={() => setNotice(false)} what={practisable ? "Esa música" : "Esta respiración"} onPlans={onLeave} plansHref={plansHref} />
      {space ? (
        <header className={styles.spaceHead}>
          <span className={styles.halo} aria-hidden="true" />
          <Title id="respiraciones-titulo">
            Espacio para <em>respirar</em>
          </Title>
          <p className={styles.sub}>
            Elige una respiración, ajusta la duración y sigue el círculo: crece al inhalar, se queda quieto al sostener y se encoge al exhalar, al
            ritmo exacto de los números.
          </p>
        </header>
      ) : null}
      <section ref={playerRef} className={styles.player} aria-label="Reproductor de respiraciones">
        <div className={styles.stage}>
          <canvas ref={canvasRef} aria-hidden="true" />
          <div className={styles.meta}>
            <span ref={leftRef}>{fmt(mins * 60)}</span>
            <span ref={roundsRef}>Ronda 0</span>
          </div>
          <div className={styles.center}>
            <div>
              <span className={styles.side} ref={sideRef} />
              <span className={styles.phase} ref={phaseRef}>
                Lista para empezar
              </span>
              <span className={styles.count} ref={countRef}>
                ·
              </span>
            </div>
          </div>
          <div className={styles.actions}>
            {skippable ? (
              <button type="button" className={styles.ghost} onClick={() => engineRef.current?.skipIntro()}>
                Saltar intro
              </button>
            ) : null}
            {practisable ? (
              <button type="button" className={styles.go} onClick={onGo} disabled={runState === "loading"}>
                {runState === "loading" ? "Cargando…" : runState === "running" ? "Pausar" : runState === "paused" ? "Continuar" : "Empezar"}
              </button>
            ) : cur.id === FREE_BREATHING_ID && LANDING.gift ? (
              <a className={styles.go} href="#regalo" onClick={onLeave}>
                Ábrela con tu regalo gratis
              </a>
            ) : (
              <button type="button" className={styles.go} onClick={() => setNotice(true)}>
                Ábrela con un plan
              </button>
            )}
            {running ? (
              <button type="button" className={styles.ghost} onClick={() => engineRef.current?.stop(false)}>
                Terminar
              </button>
            ) : null}
          </div>
        </div>

        <div className={styles.panel}>
          <div className={styles.info}>
            <div className={styles.eyebrow}>{cur.p}</div>
            {space ? (
              <h3 className={styles.name}>{cur.n}</h3>
            ) : (
              <h2 className={styles.name} id="dialog-title">
                {cur.n}
              </h2>
            )}
            <div className={styles.rhythm}>{cur.r}</div>
            <p>{cur.how}</p>
            <div className={styles.fact}>
              <b>Dato curioso</b>
              <span>{cur.f}</span>
            </div>
            {cur.warn ? <p className={styles.warn}>{cur.warn}</p> : null}
          </div>

          <div className={styles.controls}>
            <div className={styles.row} role="group" aria-label="Duración">
              <span className={styles.lab}>Duración</span>
              {[3, 5, 10].map((m) => chip(mins === m, () => setMins(m), `${m} min`))}
            </div>
            <div className={styles.row} role="group" aria-label="Guía">
              <span className={styles.lab}>Guía</span>
              {chip(guide === "voz", () => setGuide("voz"), "Voz y campana")}
              {chip(guide === "campana", () => setGuide("campana"), "Solo campana")}
              {chip(guide === "nada", () => setGuide("nada"), "Silencio")}
            </div>
            <div className={styles.row} role="group" aria-label="Introducción">
              <span className={styles.lab}>Intro</span>
              {chip(introOn, () => (setIntroOn(true), store.set("intro", "on")), "Con explicación")}
              {chip(!introOn, () => (setIntroOn(false), store.set("intro", "off")), "Directo a respirar")}
            </div>
            <div className={styles.row} role="group" aria-label="Números">
              <span className={styles.lab}>Números</span>
              {chip(!countAloud, () => (setCountAloud(false), store.set("num", "off")), "Solo en pantalla")}
              {chip(countAloud, () => (setCountAloud(true), store.set("num", "on")), "Contar en voz alta")}
            </div>
            <div className={styles.row}>
              <label className={styles.lab} htmlFor="bgsel">
                Fondo
              </label>
              <select
                id="bgsel"
                className={styles.sel}
                value={bgChoice}
                onChange={(e) => (songAllowed(e.target.value) || e.target.value === "off" ? setBgChoice(e.target.value) : setNotice(true))}
              >
                {songs.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.n}
                    {s.id === sug ? "  ★ sugerida" : ""}
                    {songAllowed(s.id) ? "" : " · con un plan"}
                  </option>
                ))}
                <option value="off">Sin fondo</option>
              </select>
              <label className={styles.vol} htmlFor="bgv">
                Volumen
                <input id="bgv" type="range" min={0} max={1} step={0.01} value={volume} onChange={(e) => setVolume(+e.target.value)} />
              </label>
            </div>
            <p className={styles.hint}>
              Sugerida para esta respiración: {sugName}.{" "}
              {activating
                ? "Como es una respiración para activarte, aquí aparecen las canciones con más energía."
                : "Como es una respiración para calmarte o soltar, aquí solo aparecen canciones tranquilas."}
            </p>
          </div>
        </div>
      </section>

      {space ? (
        <section className={styles.lib} aria-labelledby="respiraciones-lista">
          <h3 id="respiraciones-lista">Las respiraciones</h3>
          <p className={styles.sub}>Veintidós técnicas, de las más calmantes a las más activadoras. Cada una empieza con una explicación hablada.</p>
          <div className={styles.grid}>
            {BREATHINGS.map((b) => {
              const pal = paletteOf(b);
              return (
                <button
                  key={b.id}
                  type="button"
                  className={styles.card}
                  aria-current={b.id === cur.id ? "true" : "false"}
                  style={{ ["--c" as string]: pal.a, ["--t" as string]: pal.t }}
                  onClick={() => choose(b)}
                >
                  <span className={styles.top}>
                    <span className={styles.dot} aria-hidden="true" />
                    <span className={styles.n}>{b.n}</span>
                  </span>
                  <span className={styles.r}>{b.r}</span>
                  <span className={styles.p}>{b.p}</span>
                  {canPractise(b.id, access) ? null : <span className={styles.tag}>Con un plan</span>}
                </button>
              );
            })}
          </div>
        </section>
      ) : null}
    </div>
  );
}
