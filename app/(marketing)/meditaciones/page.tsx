import type { Metadata } from "next";
import Link from "next/link";
import { JsonLd } from "@/components/JsonLd";
import { LANDING } from "@/config/landing";
import { PUBLIC_MEDITATIONS } from "@/content/public-catalog";
import { MEDITATION_GROUPS } from "@/content/catalog";
import { SITE_URL } from "@/lib/site";
import styles from "../catalogo.module.css";

export const metadata: Metadata = {
  title: "Meditaciones guiadas",
  description: "Meditaciones guiadas por Hellen para sanar, soltar, manifestar, empezar el día y dormir en paz. Conoce cada una antes de empezar.",
  alternates: { canonical: "/meditaciones" },
};

const tagOf = (a: string) => (a === "free" && LANDING.gift ? "Gratis con el regalo" : a === "soon" ? "Próximamente" : "Con tu plan");

export default function MeditationsIndex() {
  return (
    <div className={`container ${styles.page}`}>
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "CollectionPage",
          name: "Meditaciones guiadas",
          url: `${SITE_URL}/meditaciones`,
          hasPart: PUBLIC_MEDITATIONS.map((m) => ({ "@type": "CreativeWork", name: m.item.title, url: `${SITE_URL}/meditaciones/${m.slug}` })),
        }}
      />
      <header className={styles.intro}>
        <span className="eyebrow">Las meditaciones</span>
        <h1>Meditaciones guiadas</h1>
        <p className="lead">
          Cada una es un recorrido con la voz de Hellen, música y una escena que acompaña. Elige por lo que estás viviendo hoy.
        </p>
      </header>
      {MEDITATION_GROUPS.map((g) => (
        <section key={g.slug} className={styles.group} aria-labelledby={`g-${g.slug}`}>
          <h2 id={`g-${g.slug}`}>{g.title}</h2>
          <p className={styles.meta}>{g.subtitle}</p>
          <ul className={styles.grid}>
            {PUBLIC_MEDITATIONS.filter((m) => m.group.slug === g.slug).map((m) => (
              <li key={m.slug}>
                <Link className={styles.card} href={`/meditaciones/${m.slug}`}>
                  <span className={styles.tag}>{tagOf(m.item.availability)}</span>
                  <h3>{m.item.title}</h3>
                  <span className={styles.meta}>
                    {m.item.minutes} minutos · {m.item.purpose}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
      <p>
        ¿Prefieres respirar? <Link href="/respiraciones">Conoce las 22 respiraciones guiadas</Link>.
      </p>
    </div>
  );
}
