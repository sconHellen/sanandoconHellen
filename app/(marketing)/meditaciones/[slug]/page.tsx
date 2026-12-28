import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import buttons from "@/components/Button.module.css";
import { JsonLd } from "@/components/JsonLd";
import { spaceOfGroup } from "@/content/spaces";
import { descriptionOf } from "@/content/meditations";
import { PUBLIC_MEDITATIONS, meditationBySlug, plain } from "@/content/public-catalog";
import { availabilityOf } from "@/content/catalog";
import { freeAccess } from "@/lib/catalog/server";
import { SITE_URL } from "@/lib/site";
import styles from "../../catalogo.module.css";

export function generateStaticParams() {
  return PUBLIC_MEDITATIONS.map((m) => ({ slug: m.slug }));
}
export const dynamicParams = false;
// Which ones are free is chosen in the panel (Admin › Gratis): read on each request.
export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const m = meditationBySlug((await params).slug);
  if (!m) return {};
  const description = m.data ? plain(descriptionOf(m.data)) : `${m.item.purpose}. Meditación guiada de ${m.item.minutes} minutos.`;
  return {
    title: `${m.item.title} · Meditación guiada`,
    description: description.slice(0, 160),
    alternates: { canonical: `/meditaciones/${m.slug}` },
    openGraph: { title: m.item.title, description, type: "article", url: `/meditaciones/${m.slug}` },
  };
}

export default async function MeditationPage({ params }: { params: Promise<{ slug: string }> }) {
  const m = meditationBySlug((await params).slug);
  if (!m) notFound();
  const { item, group, data } = m;
  const availability = availabilityOf(item, (await freeAccess()).free);
  const sky = data ? { background: `linear-gradient(160deg, rgb(${data.top.join(",")}), rgb(${data.bot.join(",")}))`, color: data.a } : undefined;
  const siblings = PUBLIC_MEDITATIONS.filter((x) => x.group.slug === group.slug && x.slug !== m.slug);
  const url = `${SITE_URL}/meditaciones/${m.slug}`;

  return (
    <div className={`container ${styles.page}`}>
      <JsonLd
        data={[
          {
            "@context": "https://schema.org",
            "@type": "CreativeWork",
            name: item.title,
            description: data ? plain(descriptionOf(data)) : item.purpose,
            url,
            timeRequired: `PT${item.minutes}M`,
            inLanguage: "es",
            genre: group.title,
            author: { "@type": "Person", name: "Hellen" },
            isAccessibleForFree: availability === "free",
          },
          {
            "@context": "https://schema.org",
            "@type": "BreadcrumbList",
            itemListElement: [
              { "@type": "ListItem", position: 1, name: "Inicio", item: `${SITE_URL}/` },
              { "@type": "ListItem", position: 2, name: "Meditaciones", item: `${SITE_URL}/meditaciones` },
              { "@type": "ListItem", position: 3, name: item.title, item: url },
            ],
          },
        ]}
      />
      <nav aria-label="Ruta" className={styles.crumbs}>
        <ol>
          <li><Link href="/">Inicio</Link></li>
          <li><Link href="/meditaciones">Meditaciones</Link></li>
          <li aria-current="page">{item.title}</li>
        </ol>
      </nav>
      <div className={styles.detail}>
        <article className={styles.body}>
          <span className="eyebrow">{group.title}</span>
          <h1>{item.title}</h1>
          <p className={styles.meta}>
            {item.minutes} minutos · {item.purpose}
          </p>
          {sky ? (
            <div className={styles.sky} style={sky} aria-hidden="true">
              {plain(data!.ln[0]?.[1] ?? item.title)}
            </div>
          ) : null}
          {data ? <p className="lead">{plain(descriptionOf(data))}</p> : <p className="lead">Muy pronto en este espacio.</p>}
          {data?.ch.length ? (
            <>
              <h2>El recorrido</h2>
              <ol className={styles.chapters}>
                {data.ch.map(([, title]) => (
                  <li key={title}>{title}</li>
                ))}
              </ol>
            </>
          ) : null}
          <p className={styles.note}>Las meditaciones acompañan tu bienestar, pero no sustituyen la atención médica o psicológica.</p>
        </article>
        <aside className={styles.aside} aria-label="Cómo escucharla">
          {availability === "free" ? (
            <>
              <h2>Escúchala gratis</h2>
              <p>Es la meditación gratuita de su espacio: sin registro ni tarjeta.</p>
              <Link className={buttons.primary} href={`/espacios/${spaceOfGroup(group.title)?.slug ?? ""}?m=${item.slug}`}>
                Escuchar gratis
              </Link>
              <Link href="/#planes">O ábrelas todas con un plan</Link>
            </>
          ) : availability === "soon" ? (
            <>
              <h2>Muy pronto</h2>
              <p>Llega pronto a los planes.</p>
              <Link className={buttons.primary} href="/#planes">Ver los planes</Link>
            </>
          ) : (
            <>
              <h2>Incluida en tu plan</h2>
              <p>Con el plan Bienestar o Premium la escuchas cuando quieras, con todas las demás meditaciones y respiraciones.</p>
              <Link className={buttons.primary} href="/#planes">Ver los planes</Link>
              <Link href="/acceso/entrar">Ya tengo mi plan: entrar</Link>
            </>
          )}
        </aside>
      </div>
      {siblings.length ? (
        <section className={styles.group} aria-labelledby="mas">
          <h2 id="mas">Más de {group.title}</h2>
          <ul className={styles.grid}>
            {siblings.map((s) => (
              <li key={s.slug}>
                <Link className={styles.card} href={`/meditaciones/${s.slug}`}>
                  <h3>{s.item.title}</h3>
                  <span className={styles.meta}>
                    {s.item.minutes} minutos · {s.item.purpose}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
