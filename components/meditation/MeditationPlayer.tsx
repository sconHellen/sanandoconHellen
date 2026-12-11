"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { PlayIcon } from "@/components/icons";
import { SubscribeNotice } from "@/components/subscribe/SubscribeNotice";
import { PracticeNotice } from "@/components/practice/PracticeNotice";
import { NOTICE_TEXT, isEmotional } from "@/lib/practice/notices";
import { clock, emphasisParts, indexAt, musicGainAt, resumePoint } from "@/lib/meditation/timeline";
import { usePlaybackLock } from "@/lib/use-playback-lock";
import styles from "./MeditationPlayer.module.css";
import space from "./SpacePlayer.module.css";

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
 * Her own synced tracks are mastered much quieter than the voice (reported 2026-12-08: "casi no
 * se escucha la música"), so they get extra gain through Web Audio (which allows > 1).
 */
const OWN_MUSIC_BOOST = 1.8;
const musicBoost = (bg: string) => (bg === "own" ? OWN_MUSIC_BOOST : 1);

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
 * playback per account and a discreet watermark.
 *
 * `variant="space"` is Hellen's space design (2026-12-08): her animated scene for this
 * meditation (an isolated iframe that follows the voice through postMessage), the caption and
 * buttons on the stage, the progress bar, and the information beside the controls.
 */
export function MeditationPlayer({
  meditation: m,
  sounds,
  startAt,
  watermark,
  trackProgress,
  endCta,
  lockedHref = "/#planes",
  variant = "classic",
  scene,
  info,
  sources,
}: {
  meditation: PlayerMeditation;
  sounds: PlayerSound[];
  startAt?: number;
  /** The person's name (or email when no name is known), shown as a discreet watermark. */
  watermark?: string;
  trackProgress: boolean;
  /** Shown when the meditation ends (free samples: the way to the plans). */
  endCta?: { href: string; label: string };
  /** Where locked options lead. */
  lockedHref?: string;
  variant?: "classic" | "space";
  /** URL of Hellen's animated scene for this meditation (space variant). */
  scene?: string;
  /** Description, "Lo que te puede regalar"... shown beside the controls (space variant). */
  info?: ReactNode;
  /** Where the voice and own music come from, when not the catalog's (a personalised meditation). */
  sources?: { voice: string; music: string | null };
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
  // Hellen's space design starts with the meditation's suggested song; the classic player with
  // her own synced track when the meditation has one.
  const [bg, setBg] = useState<string>(variant === "space" && m.sug ? m.sug : m.music ? "own" : (m.sug ?? "off"));
  const bgRef = useRef(bg);
  const sceneFrame = useRef<HTMLIFrameElement | null>(null);
  const [corner, setCorner] = useState(0);
  const [rights, setRights] = useState(false);
  const rightsShown = useRef(false);
  const [intro, setIntro] = useState(true);
  const [rate, setRate] = useState<(typeof RATES)[number]>(1);
  const [lockedHint, setLockedHint] = useState(false);

  const line = m.ln[indexAt(m.ln, t)]?.[1] ?? "";
  const chapterIndex = indexAt(m.ch, t);
  const sky = useMemo(() => ({ background: `linear-gradient(165deg, rgb(${m.top.join(",")}), rgb(${m.bot.join(",")}))`, ["--accent" as string]: m.a }), [m]);
  const voiceSrc = sources?.voice ?? `${MEDIA}/voz/${m.id}`;
  const ownMusicSrc = sources ? sources.music : `${MEDIA}/musica/${m.id}`;
  const musicSrc = bg === "own" ? ownMusicSrc : bg === "off" ? null : `${MEDIA}/fondo/${bg}`;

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
    el.src = voiceSrc;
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
      void loadAsBlob(voiceSrc).then((blobUrl) => {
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
  }, [voiceSrc, save]);

  const ensureGraph = useCallback(() => {
    if (graph.current || !music.current) return;
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    try {
      const ctx = new AC();
      const src = ctx.createMediaElementSource(music.current);
      const duck = ctx.createGain();
      const level = ctx.createGain();
      level.gain.value = musicVol * musicBoost(bgRef.current);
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
    bgRef.current = bg;
    if (graph.current) graph.current.level.gain.value = musicVol * musicBoost(bg);
  }, [musicVol, bg]);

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
        else mu.volume = Math.min(1, musicVol * target * musicBoost(bg));
      }
      if (Date.now() - lastSave.current > SAVE_EVERY_MS) save();
    }, 250);
    return () => clearInterval(id);
  }, [phase, bg, musicSrc, m.env, musicVol, save]);

  // Rights notice: one brief flash when playback starts, with the person's name (deterrent).
  useEffect(() => {
    if (!watermark || phase !== "playing" || rightsShown.current) return;
    rightsShown.current = true;
    setRights(true);
    const id = setTimeout(() => setRights(false), 1_000);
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

  // Scene: send it the voice's time every frame so it paints the right moment.
  const shownT = useRef(t);
  shownT.current = t;
  useEffect(() => {
    if (!scene) return;
    let frame = 0;
    const loop = () => {
      const time = voice.current && startedRef.current ? voice.current.currentTime : shownT.current;
      sceneFrame.current?.contentWindow?.postMessage({ t: time }, "*"); // sandboxed: no origin to name
      frame = requestAnimationFrame(loop);
    };
    frame = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(frame);
  }, [scene]);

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

  // Meditations that may bring up strong emotions: a care notice before the first start (Hellen, 2026-12-10).
  const [care, setCare] = useState(false);
  const cared = useRef(false);
  const pendingFrom = useRef<number | undefined>(undefined);
  const start = (from?: number) => {
    if (!startedRef.current && !cared.current && isEmotional(m.group)) {
      pendingFrom.current = from;
      setCare(true);
      return;
    }
    void play(from);
  };
  const careNotice = (
    <PracticeNotice
      content={care ? { eyebrow: m.group === "Sanar" ? "Sanar mis emociones" : "Calmar mi ansiedad", title: m.n, text: NOTICE_TEXT.emotional, icon: "🤍", confirm: "▶ Empezar" } : null}
      onConfirm={() => {
        cared.current = true;
        setCare(false);
        void play(pendingFrom.current);
      }}
      onClose={() => setCare(false)}
    />
  );

  const onKey = (e: React.KeyboardEvent) => {
    if ((e.target as HTMLElement).closest("input, select")) return;
    if (e.key === " " || e.key === "k") {
      e.preventDefault();
      if (phase === "playing") pause();
      else start();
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

  if (variant === "space") {
    const started = phase !== "intro";
    const caption =
      phase === "intro" ? "Lista para empezar" : phase === "ended" ? "Gracias por darte este momento" : phase === "error" ? "No se pudo cargar el audio" : line;
    const pct = Math.min(100, (t / m.end) * 100);
    const choose = (id: string) => {
      const s = sounds.find((x) => x.id === id);
      if (s?.locked) setLockedHint(true);
      else setBg(id);
    };
    const suggested = sounds.find((s) => s.id === m.sug);
    return (
      <div className={space.player} onKeyDown={onKey}>
        {careNotice}
        <div ref={stage} className={space.stage} data-drawn={scene ? "" : undefined} style={scene ? undefined : sky}>
          {scene ? (
            <iframe ref={sceneFrame} className={space.scene} src={scene} title="Escena" aria-hidden="true" tabIndex={-1} sandbox="allow-scripts" />
          ) : (
            <div className={styles.orb} aria-hidden="true" />
          )}
          <div className={space.shade} aria-hidden="true" />
          <div className={space.meta}>
            <span>{clock(m.end - t)}</span>
            <span>{started && phase !== "ended" ? `Capítulo ${chapterIndex + 1} de ${m.ch.length}` : ""}</span>
          </div>
          {watermark ? (
            <span className={`${styles.mark} ${space.mark}`} data-corner={corner} aria-hidden="true">
              © Sanando con Hellen · {watermark}
            </span>
          ) : null}
          {watermark && rights ? (
            <p className={styles.rights} role="note">
              © Sanando con Hellen · Solo para uso personal de {watermark}. No se permite grabar ni compartir este contenido.
            </p>
          ) : null}
          <div className={space.cap} aria-live="polite">
            <span className={space.chap}>{m.ch[started ? chapterIndex : 0]?.[1] ?? ""}</span>
            <span key={caption} className={space.line}>
              {emphasisParts(caption).map((p, i) => (p.em ? <em key={i}>{p.text}</em> : <span key={i}>{p.text}</span>))}
            </span>
          </div>
          <div className={space.actions}>
            {started && phase !== "ended" ? (
              <button type="button" className={space.ghost} onClick={() => seek(t - 15)} aria-label="Retroceder 15 segundos">
                −15 s
              </button>
            ) : null}
            {phase === "error" ? (
              <button type="button" className={space.go} onClick={() => ((retries.current = 0), start(t))}>
                Reintentar
              </button>
            ) : phase === "ended" ? (
              <button type="button" className={space.go} onClick={() => start(0)}>
                Escucharla otra vez
              </button>
            ) : (
              <button
                type="button"
                className={space.go}
                onClick={() =>
                  running ? pause() : started ? start() : start(resumeAt || (!intro && m.ch[1] ? m.ch[1][0] : undefined))
                }
              >
                {running ? "Pausar" : started ? "Continuar" : resumeAt ? `Seguir desde ${clock(resumeAt)}` : "Empezar"}
              </button>
            )}
            {!started && resumeAt ? (
              <button type="button" className={space.ghost} onClick={() => start(0)}>
                Desde el inicio
              </button>
            ) : null}
            {started && phase !== "ended" ? (
              <button type="button" className={space.ghost} onClick={() => seek(t + 15)} aria-label="Adelantar 15 segundos">
                +15 s
              </button>
            ) : null}
            {running && chapterIndex === 0 && m.ch[1] ? (
              <button type="button" className={space.ghost} onClick={() => seek(m.ch[1]![0])}>
                Saltar intro
              </button>
            ) : null}
            {endCta && phase === "ended" ? (
              <a className={space.ghost} href={endCta.href}>
                {endCta.label}
              </a>
            ) : null}
          </div>
          <button type="button" className={space.full} onClick={fullscreen} aria-label="Pantalla completa">
            ⤢
          </button>
        </div>

        <div
          className={space.bar}
          role="slider"
          tabIndex={0}
          aria-label="Avance"
          aria-valuemin={0}
          aria-valuemax={Math.floor(m.end)}
          aria-valuenow={Math.floor(t)}
          aria-valuetext={`${clock(t)} de ${clock(m.end)}`}
          onPointerDown={(e) => {
            const r = e.currentTarget.getBoundingClientRect();
            const at = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)) * m.end;
            if (started) seek(at);
            else start(at);
          }}
          onKeyDown={(e) => {
            if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
              e.preventDefault();
              e.stopPropagation();
              seek(t + (e.key === "ArrowRight" ? 15 : -15));
            }
          }}
        >
          <div className={space.track} />
          <div className={space.fill} style={{ width: `${pct}%` }} />
          {m.ch.slice(1).map(([at]) => (
            <span key={at} className={space.tick} style={{ left: `${(at / m.end) * 100}%` }} aria-hidden="true" />
          ))}
        </div>
        <div className={space.times}>
          <span>{clock(t)}</span>
          <span>{clock(m.end)}</span>
        </div>

        <div className={space.panel}>
          <div className={space.info}>{info}</div>
          <div className={space.controls}>
            <div className={space.row} role="group" aria-label="Inicio">
              <span className={space.lab}>Inicio</span>
              <button type="button" className={space.chip} aria-pressed={intro} onClick={() => setIntro(true)} disabled={started}>
                Con introducción
              </button>
              <button type="button" className={space.chip} aria-pressed={!intro} onClick={() => setIntro(false)} disabled={started || !m.ch[1]}>
                Directo a la meditación
              </button>
            </div>
            <div className={space.row} role="group" aria-label="Velocidad de la voz">
              <span className={space.lab}>Velocidad</span>
              {RATES.map((r) => (
                <button key={r} type="button" className={space.chip} aria-pressed={rate === r} onClick={() => setRate(r)}>
                  {r}×
                </button>
              ))}
            </div>
            <div className={space.row}>
              <label className={space.lab} htmlFor={`bg-${m.id}`}>
                Música
              </label>
              <select id={`bg-${m.id}`} className={space.sel} value={bg} onChange={(e) => choose(e.target.value)}>
                {m.music ? <option value="own">Música original de la meditación</option> : null}
                {sounds.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                    {s.id === m.sug ? "  ★ sugerida" : ""}
                    {s.locked ? " · con un plan" : ""}
                  </option>
                ))}
                <option value="off">Sin música</option>
              </select>
            </div>
            <p className={space.hint}>
              {suggested ? `Sugerida para esta meditación: ${suggested.name}. ` : ""}Aquí solo aparecen canciones tranquilas, pensadas para relajarte y
              soltar. La música baja sola cuando habla la voz.
            </p>
            <div className={space.row}>
              <span className={space.lab}>Volumen</span>
              <label className={space.vol}>
                Voz
                <input type="range" min={0} max={1} step={0.01} value={voiceVol} onChange={(e) => setVoiceVol(Number(e.target.value))} />
              </label>
              <label className={space.vol}>
                Música
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.01}
                  value={musicVol}
                  onChange={(e) => setMusicVol(Number(e.target.value))}
                  disabled={bg === "off"}
                />
              </label>
            </div>
            <p className={space.hint}>Usa audífonos si puedes y no la escuches mientras conduces.</p>
            <SubscribeNotice open={lockedHint} onClose={() => setLockedHint(false)} what="Esa música" plansHref={lockedHref} />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={styles.player} onKeyDown={onKey}>
      {careNotice}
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
              <button type="button" className={styles.start} onClick={() => start(resumeAt || (!intro && m.ch[1] ? m.ch[1][0] : undefined))}>
                <PlayIcon size={18} /> {resumeAt ? `Seguir desde ${clock(resumeAt)}` : "Comenzar"}
              </button>
              {resumeAt ? (
                <button type="button" className={styles.ghost} onClick={() => start(0)}>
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
            <button type="button" className={styles.start} onClick={() => ((retries.current = 0), start(t))}>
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
              <button type="button" className={styles.ghost} onClick={() => start(0)}>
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
            onClick={() => (running ? pause() : start())}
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
            <button type="button" aria-current={i === chapterIndex ? "true" : undefined} onClick={() => (phase === "intro" ? start(at) : seek(at))}>
              <span>{clock(at)}</span>
              <b>{title}</b>
            </button>
          </li>
        ))}
      </ol>
    </div>
  );
}
