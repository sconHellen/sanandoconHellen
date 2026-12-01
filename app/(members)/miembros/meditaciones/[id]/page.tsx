import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { MEDITATIONS, descriptionOf } from "@/content/meditations";
import { requireMember } from "@/lib/auth/session";
import { progressFor } from "@/lib/members/catalog";
import { syncedDb } from "@/lib/members/server";
import { minutesLabel, skyOf } from "@/lib/members/view";
import styles from "../../members.module.css";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const m = Object.hasOwn(MEDITATIONS, (await params).id) ? MEDITATIONS[(await params).id] : undefined;
  return { title: m?.n ?? "Meditación" };
}

export default async function MeditationPage({ params }: { params: Promise<{ id: string }> }) {
  const member = await requireMember();
  const { id } = await params;
  const m = Object.hasOwn(MEDITATIONS, id) ? MEDITATIONS[id] : undefined;
  if (!m) notFound();
  if (!member.entitlements.has("catalog")) redirect("/miembros/meditaciones");
  const p = (await progressFor(await syncedDb(), member.userId)).get(m.id);

  return (
    <>
      <nav aria-label="Ruta" className={styles.meta}>
        <Link href="/miembros/meditaciones">Meditaciones</Link> · {m.group}
      </nav>
      <header className={styles.intro} style={{ marginTop: 16 }}>
        <h1>{m.n}</h1>
        <p className={styles.meta}>
          {minutesLabel(m.end)} · {m.p}
        </p>
      </header>
      {/* The player (Phase 5, delivery 2) mounts here and replaces this preview. */}
      <div className={styles.resume} style={{ marginTop: 28 }} data-player-slot>
        <div className={styles.art} style={skyOf(m)} aria-hidden="true" />
        <div>
          <p className="lead">{descriptionOf(m)}</p>
          {p && !p.completed && p.position > 0 ? <p className={styles.meta}>La dejaste en el minuto {Math.floor(p.position / 60)}.</p> : null}
        </div>
      </div>
      <section className={styles.section} aria-labelledby="recorrido">
        <h2 id="recorrido">El recorrido</h2>
        <ol>
          {m.ch.map(([t, title]) => (
            <li key={t}>
              {title} <span className={styles.meta}>· {Math.floor(t / 60)}:{String(Math.floor(t % 60)).padStart(2, "0")}</span>
            </li>
          ))}
        </ol>
      </section>
      <p className={styles.meta} style={{ marginTop: 32 }}>
        Las meditaciones acompañan tu bienestar, pero no sustituyen la atención médica o psicológica.
      </p>
    </>
  );
}
