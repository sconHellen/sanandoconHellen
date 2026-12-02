import type { Metadata } from "next";
import Link from "next/link";
import { JsonLd } from "@/components/JsonLd";
import { LANDING } from "@/config/landing";
import { PUBLIC_BREATHINGS } from "@/content/public-catalog";
import { SITE_URL } from "@/lib/site";
import styles from "../catalogo.module.css";

export const metadata: Metadata = {
  title: "Respiraciones guiadas",
  description: "22 respiraciones guiadas por Hellen: para calmarte, dormir, concentrarte o recuperar energía. Cómo se hace cada una y para qué sirve.",
  alternates: { canonical: "/respiraciones" },
};

export default function BreathingIndex() {
  return (
    <div className={`container ${styles.page}`}>
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "CollectionPage",
          name: "Respiraciones guiadas",
          url: `${SITE_URL}/respiraciones`,
          hasPart: PUBLIC_BREATHINGS.map((b) => ({ "@type": "CreativeWork", name: b.data.n, url: `${SITE_URL}/respiraciones/${b.slug}` })),
        }}
      />
      <header className={styles.intro}>
        <span className="eyebrow">Espacio para respirar</span>
        <h1>Respiraciones guiadas</h1>
        <p className="lead">Unos minutos bastan para volver al presente. Cada técnica tiene su ritmo, su voz y su música.</p>
      </header>
      <ul className={styles.grid}>
        {PUBLIC_BREATHINGS.map((b) => (
          <li key={b.slug}>
            <Link className={styles.card} href={`/respiraciones/${b.slug}`}>
              <span className={styles.tag}>{b.free && LANDING.gift ? "Gratis con el regalo" : "Con tu plan"}</span>
              <h3>{b.data.n}</h3>
              <span className={styles.meta}>
                {b.data.r} · {b.data.p}
              </span>
            </Link>
          </li>
        ))}
      </ul>
      <p>
        ¿Buscas algo más largo? <Link href="/meditaciones">Conoce las meditaciones guiadas</Link>.
      </p>
    </div>
  );
}
