import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getDb } from "@/db/client";
import { requireMember } from "@/lib/auth/session";
import { deliveredFor } from "@/lib/custom-meditation/service";
import { MeditationPlayer } from "@/components/meditation/MeditationPlayer";
import { CALM_SOUNDS } from "@/lib/members/sounds";
import styles from "@/components/meditation/SpacePage.module.css";

export const metadata: Metadata = { title: "Tu meditación personalizada" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * A personalised meditation delivered as Hellen's package (Hellen, 2026-12-11): the same space
 * player as the catalog, with its own scene, voice and music. Only its owner, while the payment
 * stands; anyone else gets a 404 (nothing tells them it exists).
 */
export default async function MyMeditationPage({ params }: { params: Promise<{ id: string }> }) {
  const member = await requireMember();
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const found = await deliveredFor(getDb(), member.userId, id);
  if (!found?.player) notFound();
  const p = found.player;
  const minutes = Math.max(1, Math.round(p.end / 60));
  const title = p.title || `Tu meditación, ${found.callName}`;
  // Her own music first; the calm sounds too when the plan includes them.
  const sounds = member.entitlements.has("sounds") ? CALM_SOUNDS.map(({ id: s, name }) => ({ id: s, name })) : [];

  return (
    <div className={styles.space} style={{ ["--sage" as string]: p.a }}>
      <header className={styles.head}>
        <Link className={styles.back} href="/miembros#personalizada">
          ← Mi espacio
        </Link>
        <h1>
          <em>Tu meditación personalizada</em>
        </h1>
        <p className={styles.sub}>Creada por Hellen solo para ti, a partir de lo que le contaste. Escúchala las veces que quieras.</p>
      </header>

      <MeditationPlayer
        key={id}
        variant="space"
        scene={`/api/escenas/personalizada/${id}`}
        sources={{ voice: `/api/media/personalizada/${id}`, music: p.music ? `/api/media/personalizada/${id}?parte=musica` : null }}
        meditation={{ id: `personal-${id}`, n: title, group: "Tu meditación personalizada", end: p.end, a: p.a, top: p.top, bot: p.bot, ch: p.ch, ln: p.ln, env: p.env, music: p.music ? "own" : undefined }}
        sounds={sounds}
        watermark={member.name?.trim() || member.email}
        trackProgress={false}
        info={
          <>
            <span className={styles.eyebrow}>Para {found.callName}</span>
            <h2 className={styles.name}>{title}</h2>
            <span className={styles.dur}>{minutes} minutos</span>
            <p>Hellen la creó para ti, con tu nombre y lo que quieres trabajar. Busca un lugar tranquilo y no la escuches mientras conduces.</p>
          </>
        }
      />

      <p className={styles.note}>Las meditaciones acompañan tu bienestar, pero no sustituyen la atención médica o psicológica.</p>
    </div>
  );
}
