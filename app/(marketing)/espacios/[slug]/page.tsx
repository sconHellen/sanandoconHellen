import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { SpaceView, type SpaceMeditation } from "@/components/spaces/SpaceView";
import { MEDITATION_GROUP_LIST, MEDITATIONS, descriptionOf } from "@/content/meditations";
import { FREE_MEDITATIONS, SPACES, spaceBySlug } from "@/content/spaces";
import { getMember } from "@/lib/auth/session";
import { getViewerAccess } from "@/lib/media/viewer";
import { progressFor } from "@/lib/members/catalog";
import { syncedDb } from "@/lib/members/server";
import { CALM_SOUNDS } from "@/lib/members/sounds";
import styles from "../espacios.module.css";

export function generateStaticParams() {
  return SPACES.map((s) => ({ slug: s.slug }));
}
export const dynamicParams = false;

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const s = spaceBySlug((await params).slug);
  if (!s) return {};
  return {
    title: `${s.need} · Meditaciones guiadas`,
    description: `${s.line} Meditaciones guiadas por Hellen, con una gratuita para empezar sin registro.`,
    alternates: { canonical: `/espacios/${s.slug}` },
  };
}

export default async function SpacePage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ m?: string }> }) {
  const space = spaceBySlug((await params).slug);
  if (!space) notFound();
  const { m: wanted } = await searchParams;
  const group = MEDITATION_GROUP_LIST.find((g) => g.title === space.group)!;
  const meditations: SpaceMeditation[] = group.items
    .map((id) => MEDITATIONS[id])
    .filter((x) => x !== undefined)
    .map((x) => ({
      id: x.id,
      n: x.n,
      group: x.group,
      end: x.end,
      a: x.a,
      top: x.top,
      bot: x.bot,
      ch: x.ch,
      ln: x.ln,
      env: x.env,
      sug: x.sug,
      music: x.music,
      p: x.p,
      description: descriptionOf(x),
      ben: x.ben,
      dato: x.dato,
      free: FREE_MEDITATIONS.includes(x.id),
    }));

  const [access, member] = await Promise.all([getViewerAccess(), getMember().catch(() => null)]);
  const hasPlan = access.breathing;
  const progress = member && hasPlan ? Object.fromEntries([...(await progressFor(await syncedDb(), member.userId))].filter(([, p]) => !p.completed).map(([k, p]) => [k, p.position])) : {};
  const initialId = meditations.some((x) => x.id === wanted) ? wanted! : space.free;

  return (
    <div className={`container ${styles.page}`}>
      <nav aria-label="Ruta" className={styles.crumbs}>
        <Link href="/#que-necesitas">¿Qué necesitas hoy?</Link> · {space.need}
      </nav>
      <header className={styles.intro}>
        <span className="eyebrow">Espacio para meditar</span>
        <h1>{space.need}</h1>
        <p className="lead">
          {space.line} {hasPlan ? "Todas abiertas con tu plan." : "Empieza con la meditación gratuita, sin registro."}
        </p>
      </header>
      <SpaceView
        meditations={meditations}
        initialId={initialId}
        hasPlan={hasPlan}
        sounds={CALM_SOUNDS.map(({ id, name }) => ({ id, name }))}
        progress={progress}
        watermark={member ? member.name?.trim() || member.email : undefined}
        trackProgress={Boolean(member && hasPlan)}
      />
      <p className={styles.note}>Las meditaciones acompañan tu bienestar, pero no sustituyen la atención médica o psicológica.</p>
    </div>
  );
}
