import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { MEDITATIONS, descriptionOf } from "@/content/meditations";
import { requireMember } from "@/lib/auth/session";
import { progressFor } from "@/lib/members/catalog";
import { syncedDb } from "@/lib/members/server";
import { minutesLabel } from "@/lib/members/view";
import { MeditationPlayer } from "@/components/meditation/MeditationPlayer";
import { CALM_SOUNDS } from "@/lib/members/sounds";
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
      <div style={{ marginTop: 28 }}>
        <MeditationPlayer
          meditation={{ id: m.id, n: m.n, group: m.group, end: m.end, a: m.a, top: m.top, bot: m.bot, ch: m.ch, ln: m.ln, env: m.env, sug: m.sug, music: m.music }}
          sounds={CALM_SOUNDS.map(({ id, name }) => ({ id, name }))}
          startAt={p && !p.completed ? p.position : undefined}
          watermark={member.email}
          trackProgress
        />
      </div>
      <section className={styles.section} aria-labelledby="sobre">
        <h2 id="sobre">Sobre esta meditación</h2>
        <p className="lead">{descriptionOf(m)}</p>
      </section>
      <p className={styles.meta} style={{ marginTop: 32 }}>
        Las meditaciones acompañan tu bienestar, pero no sustituyen la atención médica o psicológica.
      </p>
    </>
  );
}
