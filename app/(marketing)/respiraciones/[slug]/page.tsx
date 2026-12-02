import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import buttons from "@/components/Button.module.css";
import { JsonLd } from "@/components/JsonLd";
import { LANDING } from "@/config/landing";
import { PUBLIC_BREATHINGS, breathingBySlug } from "@/content/public-catalog";
import { SITE_URL } from "@/lib/site";
import styles from "../../catalogo.module.css";

export function generateStaticParams() {
  return PUBLIC_BREATHINGS.map((b) => ({ slug: b.slug }));
}
export const dynamicParams = false;

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const b = breathingBySlug((await params).slug);
  if (!b) return {};
  return {
    title: `${b.data.n} · Respiración guiada`,
    description: `${b.data.p}. ${b.data.how}`.slice(0, 160),
    alternates: { canonical: `/respiraciones/${b.slug}` },
    openGraph: { title: b.data.n, description: b.data.p, type: "article", url: `/respiraciones/${b.slug}` },
  };
}

export default async function BreathingPage({ params }: { params: Promise<{ slug: string }> }) {
  const b = breathingBySlug((await params).slug);
  if (!b) notFound();
  const { data } = b;
  const url = `${SITE_URL}/respiraciones/${b.slug}`;
  const others = PUBLIC_BREATHINGS.filter((x) => x.slug !== b.slug).slice(0, 6);
  return (
    <div className={`container ${styles.page}`}>
      <JsonLd
        data={[
          { "@context": "https://schema.org", "@type": "HowTo", name: data.n, description: data.p, url, inLanguage: "es", step: [{ "@type": "HowToStep", text: data.how }] },
          {
            "@context": "https://schema.org",
            "@type": "BreadcrumbList",
            itemListElement: [
              { "@type": "ListItem", position: 1, name: "Inicio", item: `${SITE_URL}/` },
              { "@type": "ListItem", position: 2, name: "Respiraciones", item: `${SITE_URL}/respiraciones` },
              { "@type": "ListItem", position: 3, name: data.n, item: url },
            ],
          },
        ]}
      />
      <nav aria-label="Ruta" className={styles.crumbs}>
        <ol>
          <li><Link href="/">Inicio</Link></li>
          <li><Link href="/respiraciones">Respiraciones</Link></li>
          <li aria-current="page">{data.n}</li>
        </ol>
      </nav>
      <div className={styles.detail}>
        <article className={styles.body}>
          <span className="eyebrow">Respiración guiada · {data.r}</span>
          <h1>{data.n}</h1>
          <p className="lead">{data.p}.</p>
          <h2>Cómo se hace</h2>
          <p>{data.how}</p>
          <h2>Dato curioso</h2>
          <p>{data.f}</p>
          {data.warn ? <p className={styles.aside}>{data.warn}</p> : null}
          <p className={styles.note}>Las respiraciones acompañan tu bienestar, pero no sustituyen la atención médica o psicológica.</p>
        </article>
        <aside className={styles.aside} aria-label="Cómo practicarla">
          {b.free && LANDING.gift ? (
            <>
              <h2>Es parte del regalo</h2>
              <p>Déjame tu correo y practícala gratis con su guía de voz y su música.</p>
              <Link className={buttons.primary} href="/#regalo">Recibir mi regalo gratis</Link>
            </>
          ) : (
            <>
              <h2>Incluida en tu plan</h2>
              <p>Con el plan Básico o Premium la practicas guiada, con voz, conteo y música, cuando quieras.</p>
              <Link className={buttons.primary} href="/#planes">Ver los planes</Link>
              <Link href="/acceso/entrar">Ya tengo mi plan: entrar</Link>
            </>
          )}
        </aside>
      </div>
      <section className={styles.group} aria-labelledby="mas">
        <h2 id="mas">Otras respiraciones</h2>
        <ul className={styles.grid}>
          {others.map((o) => (
            <li key={o.slug}>
              <Link className={styles.card} href={`/respiraciones/${o.slug}`}>
                <h3>{o.data.n}</h3>
                <span className={styles.meta}>{o.data.p}</span>
              </Link>
            </li>
          ))}
        </ul>
        <Link href="/respiraciones">Ver las 22 respiraciones</Link>
      </section>
    </div>
  );
}
