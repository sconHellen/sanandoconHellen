import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { MEDITATIONS, MEDITATION_GROUP_LIST, descriptionOf, minutesOf } from "@/content/meditations";
import { requireMember } from "@/lib/auth/session";
import { progressFor } from "@/lib/members/catalog";
import { syncedDb } from "@/lib/members/server";
import { sceneUrl } from "@/lib/media/scenes";
import { MeditationPlayer } from "@/components/meditation/MeditationPlayer";
import { CALM_SOUNDS } from "@/lib/members/sounds";
import styles from "@/components/meditation/SpacePage.module.css";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const m = Object.hasOwn(MEDITATIONS, (await params).id) ? MEDITATIONS[(await params).id] : undefined;
  return { title: m?.n ?? "Meditación" };
}

/**
 * A meditation inside its space, as Hellen designed each space (design/meditaciones/<space>,
 * 2026-12-08): the space's name, the player with this meditation's own scene, its information
 * beside the controls, and the other meditations of the same space below.
 */
export default async function MeditationPage({ params }: { params: Promise<{ id: string }> }) {
  const member = await requireMember();
  const { id } = await params;
  const m = Object.hasOwn(MEDITATIONS, id) ? MEDITATIONS[id] : undefined;
  if (!m) notFound();
  if (!member.entitlements.has("catalog")) redirect("/miembros#mi-plan");
  const progress = await progressFor(await syncedDb(), member.userId);
  const p = progress.get(m.id);
  const group = MEDITATION_GROUP_LIST.find((g) => g.title === m.group);
  const siblings = (group?.items ?? [m.id]).flatMap((x) => (Object.hasOwn(MEDITATIONS, x) ? [MEDITATIONS[x]!] : []));

  return (
    <div className={styles.space} style={{ ["--sage" as string]: m.a }}>
      <header className={styles.head}>
        <Link className={styles.back} href="/miembros#meditaciones">
          ← Espacio para meditar
        </Link>
        <h1>
          <em>{m.group}</em>
        </h1>
        <p className={styles.sub}>
          Elige una meditación, decide si quieres escuchar la introducción, la velocidad de la voz y la música. Cada meditación trae su canción
          sugerida.
        </p>
      </header>

      <MeditationPlayer
        key={m.id}
        variant="space"
        scene={sceneUrl(m.id)}
        meditation={{ id: m.id, n: m.n, group: m.group, end: m.end, a: m.a, top: m.top, bot: m.bot, ch: m.ch, ln: m.ln, env: m.env, sug: m.sug, music: m.music }}
        sounds={CALM_SOUNDS.map(({ id, name }) => ({ id, name }))}
        startAt={p && !p.completed ? p.position : undefined}
        watermark={member.name?.trim() || member.email}
        trackProgress
        info={
          <>
            <span className={styles.eyebrow}>{m.group}</span>
            <h2 className={styles.name}>{m.n}</h2>
            <span className={styles.dur}>{minutesOf(m)} minutos</span>
            <p>{descriptionOf(m)}</p>
            {m.ben.length ? (
              <div className={styles.about}>
                <h3>Lo que te puede regalar</h3>
                <ul>
                  {m.ben.map((b) => (
                    <li key={b}>{b}</li>
                  ))}
                </ul>
              </div>
            ) : null}
            {m.dato ? (
              <div className={styles.about}>
                <h3>Un dato curioso</h3>
                <p>{m.dato}</p>
              </div>
            ) : null}
          </>
        }
      />

      <section className={styles.lib} aria-labelledby="espacio-lista">
        <h2 id="espacio-lista">{m.group}</h2>
        <p className={styles.sub}>Todas con la voz de Hellen. Poco a poco se irán sumando más.</p>
        <ul>
          {siblings.map((s) => {
            const done = progress.get(s.id)?.completed;
            return (
              <li key={s.id}>
                <Link
                  className={styles.card}
                  href={`/miembros/meditaciones/${s.id}`}
                  aria-current={s.id === m.id ? "true" : undefined}
                  style={{ ["--c" as string]: s.a, ["--t" as string]: `rgb(${s.bot.join(",")})` }}
                >
                  <span className={styles.tx}>
                    <span className={styles.n}>{s.n}</span>
                    <span className={styles.m}>
                      {minutesOf(s)} min · {s.p}
                      {done ? " · Escuchada" : ""}
                    </span>
                  </span>
                  <span className={styles.pl} aria-hidden="true">
                    <svg viewBox="0 0 10 12">
                      <path d="M0 0L10 6L0 12Z" fill="currentColor" />
                    </svg>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      </section>

      <p className={styles.note}>Las meditaciones acompañan tu bienestar, pero no sustituyen la atención médica o psicológica.</p>
    </div>
  );
}
