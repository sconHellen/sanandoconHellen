import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SpaceView, type SpaceMeditation } from "@/components/spaces/SpaceView";
import { MEDITATION_GROUP_LIST, MEDITATIONS, descriptionOf } from "@/content/meditations";
import { SPACES, spaceBySlug } from "@/content/spaces";
import { freeOfGroup } from "@/lib/catalog/free-access";
import { freeAccess } from "@/lib/catalog/server";
import { getMember } from "@/lib/auth/session";
import { getViewerAccess } from "@/lib/media/viewer";
import { progressFor } from "@/lib/members/catalog";
import { syncedDb } from "@/lib/members/server";
import { CALM_SOUNDS } from "@/lib/members/sounds";
import { NightArea } from "@/components/members/NightArea";
import { sceneUrl } from "@/lib/media/scenes";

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
  const { free } = await freeAccess();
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
      free: free.includes(x.id),
    }));

  const [access, member] = await Promise.all([getViewerAccess(), getMember().catch(() => null)]);
  const hasPlan = access.breathing;
  const progress = member && hasPlan ? Object.fromEntries([...(await progressFor(await syncedDb(), member.userId))].filter(([, p]) => !p.completed).map(([k, p]) => [k, p.position])) : {};
  // Scenes only for what this visitor may open (the scene route checks it again).
  for (const x of meditations) if (hasPlan || x.free) x.scene = sceneUrl(x.id);
  const initialId = meditations.some((x) => x.id === wanted) ? wanted! : (freeOfGroup(group.items, free) ?? meditations[0]!.id);

  return (
    <NightArea>
      <SpaceView
        title={space.need}
        line={space.line}
        meditations={meditations}
        initialId={initialId}
        hasPlan={hasPlan}
        sounds={CALM_SOUNDS.map(({ id, name }) => ({ id, name }))}
        progress={progress}
        watermark={member ? member.name?.trim() || member.email : undefined}
        trackProgress={Boolean(member && hasPlan)}
      />
    </NightArea>
  );
}
