import type { Metadata } from "next";
import Link from "next/link";
import buttons from "@/components/Button.module.css";
import { CheckIcon, LockIcon, PlayIcon } from "@/components/icons";
import { MEDITATION_GROUP_LIST, MEDITATIONS } from "@/content/meditations";
import { requireMember } from "@/lib/auth/session";
import { progressFor } from "@/lib/members/catalog";
import { syncedDb } from "@/lib/members/server";
import { groupSlug, minutesLabel, percent, skyOf } from "@/lib/members/view";
import styles from "../members.module.css";

export const metadata: Metadata = { title: "Meditaciones" };

export default async function MeditationsTab({ searchParams }: { searchParams: Promise<{ grupo?: string }> }) {
  const member = await requireMember();
  const { grupo } = await searchParams;
  const hasPlan = member.entitlements.has("catalog");
  const progress = await progressFor(await syncedDb(), member.userId);
  const groups = MEDITATION_GROUP_LIST.filter((g) => !grupo || groupSlug(g.title) === grupo);
  const items = groups.flatMap((g) => g.items.map((id) => MEDITATIONS[id]).filter((m) => m !== undefined));

  return (
    <>
      <header className={styles.intro}>
        <span className="eyebrow">Meditaciones guiadas</span>
        <h1>Encuentra la meditación que necesitas hoy</h1>
        <p className="lead">Elige según cómo te sientes o el momento del día. Cierra los ojos, respira y déjate guiar.</p>
      </header>
      <nav className={styles.filters} aria-label="Filtrar por grupo">
        <Link className={styles.chip} href="/miembros/meditaciones" aria-current={!grupo ? "true" : undefined}>
          Todas
        </Link>
        {MEDITATION_GROUP_LIST.map((g) => (
          <Link key={g.title} className={styles.chip} href={`/miembros/meditaciones?grupo=${groupSlug(g.title)}`} aria-current={grupo === groupSlug(g.title) ? "true" : undefined}>
            {g.title}
          </Link>
        ))}
      </nav>
      <ul className={styles.grid}>
        {items.map((m) => {
          const p = progress.get(m.id);
          const pct = p && !p.completed ? percent(p.position, m.end) : 0;
          return (
            <li key={m.id}>
              <article className={styles.card}>
                <div className={styles.art} style={skyOf(m)} aria-hidden="true" />
                <div className={styles.body}>
                  <span className={styles.meta}>
                    {m.group} · {minutesLabel(m.end)}
                  </span>
                  <h2>{m.n}</h2>
                  <p className={styles.purpose}>{m.p}</p>
                  {p?.completed ? (
                    <span className={styles.done}>
                      <CheckIcon size={16} /> Escuchada
                    </span>
                  ) : pct > 0 ? (
                    <div className={styles.bar} role="img" aria-label={`Escuchada al ${pct} %`}>
                      <span style={{ width: `${pct}%` }} />
                    </div>
                  ) : null}
                  {hasPlan ? (
                    <Link className={`${buttons.soft} ${buttons.small} ${styles.cta}`} href={`/miembros/meditaciones/${m.id}`}>
                      <PlayIcon /> {pct > 0 ? "Continuar" : "Escuchar"}
                    </Link>
                  ) : (
                    <Link className={`${buttons.outline} ${buttons.small} ${styles.cta}`} href="/#planes">
                      <LockIcon size={14} /> Con tu plan
                    </Link>
                  )}
                </div>
              </article>
            </li>
          );
        })}
      </ul>
    </>
  );
}
