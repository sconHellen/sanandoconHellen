"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { PlayIcon } from "@/components/icons";
import { SubscribeNotice } from "@/components/subscribe/SubscribeNotice";
import { clock, emphasisParts, indexAt, musicGainAt, resumePoint } from "@/lib/meditation/timeline";
import { usePlaybackLock } from "@/lib/use-playback-lock";
import styles from "./MeditationPlayer.module.css";

export interface PlayerMeditation {
  id: string;
  n: string;
  group: string;
  end: number;
  a: string;
  top: number[];
  bot: number[];
  ch: [number, string][];
  ln: [number, string][];
  env?: string;
  /** Suggested background sound id (meditations without their own music). */
  sug?: string;
  /** Own music track, kept in sync with the voice. */
  music?: string;
}

export interface PlayerSound {
  id: string;
  name: string;
  /** Shown but not selectable without a plan (free samples keep only their suggested music). */
  locked?: boolean;
}

const RATES = [0.75, 1, 1.25, 1.5, 2] as const;

type Phase = "intro" | "loading" | "playing" | "paused" | "ended" | "error";

const MEDIA = "/api/media/meditaciones";

/**
 * Downloads a protected audio file with fetch (same path as the breathing player: connect-src,
 * CORS) and returns a local blob URL. Used when the <audio> element cannot stream the signed URL
 * directly (browser rules, an expired link on a long meditation...). Logs the server's reason.
 */
async function loadAsBlob(url: string): Promise<string | null> {
  try {
    const res = await fetch(url);
    if (!res.ok) {
      console.error(`[player] ${url}: ${res.status} ${(await res.text()).slice(0, 200)}`);
      return null;
    }
    return URL.createObjectURL(await res.blob());
  } catch (e) {
    console.error(`[player] ${url}: ${e instanceof Error ? e.message : e}`);
    return null;
  }
}
const SAVE_EVERY_MS = 15_000;

/**
 * Meditation player: Hellen's voice, her music (own synced track, or a background sound the
 * person can change) that ducks while she speaks, her lines on screen, chapters, resume, one
 * playback per account and a discreet watermark. The scene is the shared one (C1); the
 * original animated scenes replace it in a later delivery.
 */
export function MeditationPlayer({
  meditation: m,
  sounds,
  startAt,
  watermark,
  trackProgress,
  endCta,
  lockedHref = "/#planes",
}: {
  meditation: PlayerMeditation;
  sounds: PlayerSound[];
  startAt?: number;
  watermark?: string;
  trackProgress: boolean;
  /** Shown when the meditation ends (free samples: the way to the plans). */
  endCta?: { href: string; label: string };
  /** Where locked options lead. */
  lockedHref?: string;
}) {
  const voice = useRef<HTMLAudioElement | null>(null);
  const music = useRef<HTMLAudioElement | null>(null);
  const graph = useRef<{ ctx: AudioContext; duck: GainNode; level: GainNode } | null>(null);
  const stage = useRef<HTMLDivElement | null>(null);
  const retries = useRef(0);
  const startedRef = useRef(false);
  const lastSave = useRef(0);

  const resumeAt = resumePoint(startAt, m.end);
  const [phase, setPhase] = useState<Phase>("intro");
  const [t, setT] = useState(resumeAt);
  const [voiceVol, setVoiceVol] = useState(1);
  const [musicVol, setMusicVol] = useState(0.7);
  const [bg, setBg] = useState<string>(m.music ? "own" : m.sug ?? "off");
  const [corner, setCorner] = useState(0);
  const [rights, setRights] = useState(false);
  const rightsShown = useRef(false);
  const [intro, setIntro] = useState(true);
  const [rate, setRate] = useState<(typeof RATES)[number]>(1);
  const [lockedHint, setLockedHint] = useState(false);

  const line = m.ln[indexAt(m.ln, t)]?.[1] ?? "";
  const chapterIndex = indexAt(m.ch, t);
  const sky = useMemo(() => ({ background: `linear-gradient(165deg, rgb(${m.top.join(",")}), rgb(${m.bot.join(",")}))`, ["--accent" as string]: m.a }), [m]);
  const musicSrc = bg === "own" ? `${MEDIA}/musica/${m.id}` : bg === "off" ? null : `${MEDIA}/fondo/${bg}`;

  // ---------- progress (server side, so "Retomar" works on any device)
  const save = useCallback(
    (completed = false) => {
      if (!trackProgress || !voice.current) return;
      lastSave.current = Date.now();
      void fetch("/api/progress", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ meditation: m.id, position: voice.current.currentTime, completed }),
        keepalive: true,
      }).catch(() => undefined);
    },
    [m.id, trackProgress],
  );

  // ---------- audio elements
  const ensureVoice = useCallback(() => {
    if (voice.current) return voice.current;
    const el = new Audio();
    el.preload = "auto";
    el.src = `${MEDIA}/voz/${m.id}`;
    el.addEventListener("playing", () => setPhase("playing"));
    el.addEventListener("pause", () => {
      if (!el.ended) setPhase((p) => (p === "playing" ? "paused" : p));
      music.current?.pause();
    });
    el.addEventListener("waiting", () => setPhase((p) => (p === "playing" ? "loading" : p)));
    el.addEventListener("ended", () => {
      setPhase("ended");
      music.current?.pause();
      save(true);
    });
    el.addEventListener("error", () => {
      // Streaming the signed URL failed (blocked by the browser, or the link expired on a long
      // meditation). Download the file once and keep playing from the same point.
      console.warn(`[player] voice stream error ${el.error?.code ?? "?"} — downloading instead`);
      if (retries.current >= 1) {
        setPhase("error");
        return;
      }
      retries.current++;
      const at = el.currentTime;
      const wasPlaying = startedRef.current;
      void loadAsBlob(`${MEDIA}/voz/${m.id}`).then((blobUrl) => {
        if (!blobUrl) {
          setPhase("error");
          return;
        }
        el.src = blobUrl;
        el.addEventListener(
          "loadedmetadata",
          () => {
            el.currentTime = at;
            if (wasPlaying) void el.play().catch(() => setPhase("error"));
          },
          { once: true },
        );
      });
    });
    voice.current = el;
    return el;
  }, [m.id, save]);

  const ensureGraph = useCallback(() => {
    if (graph.current || !music.current) return;
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    try {
      const ctx = new AC();
      const src = ctx.createMediaElementSource(music.current);
      const duck = ctx.createGain();
      const level = ctx.createGain();
      level.gain.value = musicVol;
      src.connect(duck).connect(level).connect(ctx.destination);
      graph.current = { ctx, duck, level };
    } catch {
      graph.current = null; // falls back to element volume
    }
  }, [musicVol]);

  // Music element follows the chosen source.
  useEffect(() => {
    if (!musicSrc) {
      music.current?.pause();
      return;
    }
    if (!music.current) {
      const el = new Audio();
      el.crossOrigin = "anonymous"; // needed to route it through Web Audio for the ducking
      el.preload = "none"; // nothing is downloaded until the person presses play
      el.addEventListener("error", () => {
        // Same fallback as the voice: download the track once.
        const src = el.dataset.route;
        if (!src || el.dataset.blob === src) return;
        el.dataset.blob = src;
        const at = voice.current?.currentTime ?? 0;
        void loadAsBlob(src).then((blobUrl) => {
          if (!blobUrl || el.dataset.route !== src) return;
          el.src = blobUrl;
          if (voice.current && !voice.current.paused) {
            el.addEventListener("loadedmetadata", () => ((el.currentTime = el.loop ? 0 : at), void el.play().catch(() => undefined)), { once: true });
          }
        });
      });
      music.current = el;
    }
    const el = music.current;
    el.loop = bg !== "own";
    el.dataset.route = musicSrc;
    el.src = musicSrc;
    if (voice.current && !voice.current.paused) {
      if (bg === "own") el.currentTime = voice.current.currentTime;
      void el.play().catch(() => undefined);
    }
  }, [musicSrc, bg]);

  // Speed (Hellen's player: 0.75x–2x). Her own music follows the voice; a background keeps its pace.
  useEffect(() => {
    if (voice.current) voice.current.playbackRate = rate;
    if (music.current && bg === "own") music.current.playbackRate = rate;
  }, [rate, bg]);

  // Volumes.
  useEffect(() => {
    if (voice.current) voice.current.volume = voiceVol;
  }, [voiceVol]);
  useEffect(() => {
    if (graph.current) graph.current.level.gain.value = musicVol;
  }, [musicVol]);

  // Sync loop: time, own-music drift, ducking, periodic save.
  useEffect(() => {
    if (phase !== "playing" && phase !== "loading") return;
    const id = setInterval(() => {
      const v = voice.current;
      if (!v) return;
      const now = v.currentTime;
      setT(now);
      const mu = music.current;
      if (mu && musicSrc) {
        if (bg === "own" && Math.abs(mu.currentTime - now) > 0.35) {
          try {
            mu.currentTime = now;
          } catch {
            /* not seekable yet */
          }
        }
        const target = musicGainAt(m.env, now);
        if (graph.current) graph.current.duck.gain.setTargetAtTime(target, graph.current.ctx.currentTime, target < 1 ? 0.6 : 1.8);
        else mu.volume = Math.min(1, musicVol * target);
      }
      if (Date.now() - lastSave.current > SAVE_EVERY_MS) save();
    }, 250);
    return () => clearInterval(id);
  }, [phase, bg, musicSrc, m.env, musicVol, save]);

  // Rights notice: the first seconds of each playback, with the person's email (deterrent).
  useEffect(() => {
    if (!watermark || phase !== "playing" || rightsShown.current) return;
    rightsShown.current = true;
    setRights(true);
    const id = setTimeout(() => setRights(false), 7_000);
    return () => clearTimeout(id);
  }, [watermark, phase]);

  // Watermark moves between corners now and then.
  useEffect(() => {
    if (!watermark) return;
    const id = setInterval(() => setCorner((c) => (c + 1) % 4), 45_000);
    return () => clearInterval(id);
  }, [watermark]);

  // Leaving the page: keep the place and stop the sound.
  useEffect(() => {
    const onHide = () => {
      if (voice.current && !voice.current.paused) save();
    };
    window.addEventListener("pagehide", onHide);
    return () => {
      window.removeEventListener("pagehide", onHide);
      onHide();
      voice.current?.pause();
      music.current?.pause();
      void graph.current?.ctx.close().catch(() => undefined);
    };
  }, [save]);

  // ---------- controls
  const play = useCallback(
    async (from?: number) => {
      const v = ensureVoice();
      if (from !== undefined) {
        if (v.readyState >= 1) v.currentTime = from;
        else v.addEventListener("loadedmetadata", () => (v.currentTime = from), { once: true });
        setT(from);
      }
      if (phase === "intro" || phase === "error") setPhase("loading");
      v.playbackRate = rate;
      ensureGraph();
      await graph.current?.ctx.resume().catch(() => undefined);
      startedRef.current = true;
      try {
        await v.play();
        if (music.current && musicSrc) {
          if (bg === "own") {
            music.current.currentTime = v.currentTime;
            music.current.playbackRate = rate;
          }
          void music.current.play().catch(() => undefined);
        }
      } catch (e) {
        // A failing source raises the element's "error" event, which downloads the file instead.
        if (!(e instanceof DOMException && (e.name === "NotSupportedError" || e.name === "AbortError"))) setPhase("error");
      }
    },
    [ensureVoice, ensureGraph, phase, musicSrc, bg, rate],
  );

  const pause = useCallback(() => {
    voice.current?.pause();
    save();
  }, [save]);

  const seek = useCallback(
    (to: number) => {
      const v = voice.current;
      const at = Math.max(0, Math.min(m.end - 1, to));
      setT(at);
      if (!v) return;
      v.currentTime = at;
      if (bg === "own" && music.current) music.current.currentTime = at;
    },
    [m.end, bg],
  );

  // Another device or tab started playing on this account: pause here.
  usePlaybackLock(phase === "playing", pause);

  // Lock screen / headphone controls.
  useEffect(() => {
    if (!("mediaSession" in navigator)) return;
    navigator.mediaSession.metadata = new MediaMetadata({ title: m.n, artist: "Hellen", album: m.group });
    navigator.mediaSession.setActionHandler("play", () => void play());
    navigator.mediaSession.setActionHandler("pause", pause);
    navigator.mediaSession.setActionHandler("seekbackward", () => seek((voice.current?.currentTime ?? 0) - 15));
    navigator.mediaSession.setActionHandler("seekforward", () => seek((voice.current?.currentTime ?? 0) + 15));
  }, [m, play, pause, seek]);

  const onKey = (e: React.KeyboardEvent) => {
    if ((e.target as HTMLElement).closest("input, select")) return;
    if (e.key === " " || e.key === "k") {
      e.preventDefault();
      if (phase === "playing") pause();
      else void play();
    } else if (e.key === "ArrowRight") seek(t + 15);
    else if (e.key === "ArrowLeft") seek(t - 15);
  };

  const fullscreen = () => {
    const el = stage.current;
    if (!el) return;
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
    else void el.requestFullscreen?.().catch(() => undefined);
  };

  const running = phase === "playing" || phase === "loading";

  return (
    <div className={styles.player} onKeyDown={onKey}>
      <div ref={stage} className={styles.stage} style={sky} data-running={running || undefined}>
        <div className={styles.orb} aria-hidden="true" />
        {watermark ? (
          <span className={styles.mark} data-corner={corner} aria-hidden="true">
            © Sanando con Hellen · {watermark}
          </span>
        ) : null}
        {watermark && rights ? (
          <p className={styles.rights} role="note">
            © Sanando con Hellen · Solo para uso personal de {watermark}. No se permite grabar ni compartir este contenido.
          </p>
        ) : null}

        {phase === "intro" ? (
          <div className={styles.intro}>
            <p>Siéntate o acuéstate como te resulte más cómodo, usa audífonos si puedes y deja que la voz te guíe. No la escuches mientras conduces.</p>
            <div className={styles.introActions}>
              <button type="button" className={styles.start} onClick={() => void play(resumeAt || (!intro && m.ch[1] ? m.ch[1][0] : undefined))}>
                <PlayIcon size={18} /> {resumeAt ? `Seguir desde ${clock(resumeAt)}` : "Comenzar"}
              </button>
              {resumeAt ? (
                <button type="button" className={styles.ghost} onClick={() => void play(0)}>
                  Empezar desde el inicio
                </button>
              ) : null}
            </div>
          </div>
        ) : (
          <div className={styles.overlay} aria-live="polite">
            <span className={styles.chapter}>{m.ch[chapterIndex]?.[1] ?? ""}</span>
            <p key={line} className={styles.line}>
              {emphasisParts(line).map((p, i) => (p.em ? <em key={i}>{p.text}</em> : <span key={i}>{p.text}</span>))}
            </p>
          </div>
        )}
        {phase === "error" ? (
          <div className={styles.intro} role="alert">
            <p>No se pudo cargar el audio. Revisa tu conexión e inténtalo de nuevo.</p>
            <button type="button" className={styles.start} onClick={() => ((retries.current = 0), void play(t))}>
              Reintentar
            </button>
          </div>
        ) : null}
        {phase === "ended" ? (
          <div className={styles.intro}>
            <p>Gracias por darte este espacio.</p>
            <div className={styles.introActions}>
              {endCta ? (
                <a className={styles.start} href={endCta.href}>
                  {endCta.label}
                </a>
              ) : null}
              <button type="button" className={styles.ghost} onClick={() => void play(0)}>
                Escucharla otra vez
              </button>
            </div>
          </div>
        ) : null}
      </div>

      <div className={styles.controls}>
        <div className={styles.row}>
          <button type="button" className={styles.round} onClick={() => seek(t - 15)} aria-label="Retroceder 15 segundos" disabled={phase === "intro"}>
            −15
          </button>
          <button
            type="button"
            className={styles.main}
            onClick={() => (running ? pause() : void play())}
            aria-label={running ? "Pausar" : "Reproducir"}
          >
            {running ? <span className={styles.pauseIcon} aria-hidden="true" /> : <PlayIcon size={20} />}
          </button>
          <button type="button" className={styles.round} onClick={() => seek(t + 15)} aria-label="Adelantar 15 segundos" disabled={phase === "intro"}>
            +15
          </button>
          <span className={styles.time}>
            {clock(t)} / {clock(m.end)}
          </span>
          <button type="button" className={styles.round} onClick={fullscreen} aria-label="Pantalla completa">
            ⤢
          </button>
        </div>
        <div className={styles.track}>
          <input
            type="range"
            min={0}
            max={Math.floor(m.end)}
            step={1}
            value={Math.floor(t)}
            onChange={(e) => seek(Number(e.target.value))}
            aria-label="Posición"
            aria-valuetext={`${clock(t)} de ${clock(m.end)}`}
            disabled={phase === "intro"}
          />
          {m.ch.slice(1).map(([at]) => (
            <span key={at} className={styles.tick} style={{ left: `${(at / m.end) * 100}%` }} aria-hidden="true" />
          ))}
        </div>
        <div className={styles.options}>
          <div role="group" aria-label="Inicio" className={styles.segment}>
            <span>Inicio</span>
            <button type="button" aria-pressed={intro} onClick={() => setIntro(true)} disabled={phase !== "intro"}>
              Con introducción
            </button>
            <button type="button" aria-pressed={!intro} onClick={() => setIntro(false)} disabled={phase !== "intro" || !m.ch[1]}>
              Directo a la meditación
            </button>
          </div>
          <div role="group" aria-label="Velocidad de la voz" className={styles.segment}>
            <span>Velocidad</span>
            {RATES.map((r) => (
              <button key={r} type="button" aria-pressed={rate === r} onClick={() => setRate(r)}>
                {String(r).replace(".", ",")}x
              </button>
            ))}
          </div>
        </div>
        <div className={styles.mix}>
          <label>
            Voz
            <input type="range" min={0} max={1} step={0.05} value={voiceVol} onChange={(e) => setVoiceVol(Number(e.target.value))} />
          </label>
          <label>
            Música
            <input type="range" min={0} max={1} step={0.05} value={musicVol} onChange={(e) => setMusicVol(Number(e.target.value))} disabled={bg === "off"} />
          </label>
          {m.music ? null : (
            <label>
              Fondo
              <select
                value={bg}
                onChange={(e) => {
                  const s = sounds.find((x) => x.id === e.target.value);
                  if (s?.locked) {
                    setLockedHint(true);
                    return;
                  }
                  setBg(e.target.value);
                }}
              >
                <option value="off">Sin música</option>
                {sounds.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                    {s.id === m.sug ? " (sugerida)" : ""}
                    {s.locked ? " · con un plan" : ""}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>
        <SubscribeNotice open={lockedHint} onClose={() => setLockedHint(false)} what="Esa música" plansHref={lockedHref} />
        <p className={styles.hint}>La música baja sola cuando habla la voz. Toca un capítulo para ir directamente a esa parte.</p>
      </div>

      <ol className={styles.chapters} aria-label="Capítulos">
        {m.ch.map(([at, title], i) => (
          <li key={at}>
            <button type="button" aria-current={i === chapterIndex ? "true" : undefined} onClick={() => (phase === "intro" ? void play(at) : seek(at))}>
              <span>{clock(at)}</span>
              <b>{title}</b>
            </button>
          </li>
        ))}
      </ol>
    </div>
  );
}
