import type { Metadata } from "next";
import Link from "next/link";
import Image from "next/image";
import buttons from "@/components/Button.module.css";
import { JsonLd } from "@/components/JsonLd";
import { GiftSection } from "@/components/landing/GiftSection";
import { Plans } from "@/components/landing/Plans";
import { FreeTrial } from "@/components/redesign/FreeTrial";
import { ToneArt } from "@/components/redesign/ToneArt";
import { LANDING } from "@/config/landing";
import { PLANS, SERVICES, checkoutHref, formatUsd } from "@/config/plans";
import { STORE } from "@/config/store";
import { BREATHINGS } from "@/content/breathing";
import { FAQ } from "@/content/faq";
import { MEDITATIONS, MEDITATION_GROUP_LIST } from "@/content/meditations";
import { BREATHING_SPACE, FREE_TRIAL_MEDITATION, SPACES } from "@/content/spaces";
import { landingStructuredData } from "@/content/structured-data";
import { TESTIMONIALS } from "@/content/testimonials";
import { getViewerAccess } from "@/lib/media/viewer";
import bowls from "@/public/images/hellen-cuencos.jpg";
import portrait from "@/public/images/hellen-retrato.jpg";
import styles from "./page.module.css";

const DESCRIPTION =
  "Meditaciones y respiraciones guiadas en español para descansar, gestionar tus emociones y reconectar contigo. Escucha una gratis, sin registro.";

export const metadata: Metadata = {
  title: { absolute: "Sanando con Hellen · Meditaciones guiadas en español" },
  description: DESCRIPTION,
  alternates: { canonical: "/" },
  openGraph: {
    type: "website",
    locale: "es_ES",
    siteName: "Sanando con Hellen",
    title: "Un lugar para volver a ti, cada vez que lo necesites",
    description: DESCRIPTION,
    url: "/",
    images: [{ url: "/images/hellen-cuencos.jpg", width: 941, height: 1672, alt: "Hellen meditando junto a cuencos tibetanos" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "Sanando con Hellen · Meditaciones guiadas en español",
    description: DESCRIPTION,
    images: ["/images/hellen-cuencos.jpg"],
  },
};

function SectionHead({ eyebrow, title, id, text }: { eyebrow: string; title: string; id: string; text?: string }) {
  return (
    <div className={styles.head}>
      <span className="eyebrow">{eyebrow}</span>
      <h2 id={id}>{title}</h2>
      {text ? <p className="lead">{text}</p> : null}
    </div>
  );
}

export default async function HomePage() {
  const access = await getViewerAccess();
  const meditationCount = Object.keys(MEDITATIONS).length;
  const trial = MEDITATIONS[FREE_TRIAL_MEDITATION]!;
  const countOf = (group: string) => MEDITATION_GROUP_LIST.find((g) => g.title === group)?.items.length ?? 0;
  const store = STORE.filter((i) => i.visible);

  return (
    <>
      <JsonLd data={landingStructuredData()} />

      {/* 01 · Portada emocional */}
      <section className={`container ${styles.hero}`}>
        <div className={styles.heroText}>
          <span className="eyebrow">Tu momento de calma</span>
          <h1 className={styles.display}>
            Una mente en calma.
            <br />
            Una vida más ligera.
          </h1>
          <p className={styles.heroLead}>Meditaciones y respiraciones guiadas para descansar, gestionar tus emociones y reconectar contigo.</p>
          <div className={styles.ctas}>
            <a className={buttons.primary} href="#que-necesitas">
              Comienza tu viaje
            </a>
            <a className={styles.textLink} href="#gratis">
              Escucha una meditación gratis
            </a>
          </div>
          <p className={styles.stats}>
            {meditationCount} meditaciones · {BREATHINGS.length} respiraciones · A tu ritmo, 24/7
          </p>
          <p className={styles.heroNote}>Un lugar para volver a ti, cada vez que lo necesites. Desde {formatUsd(PLANS.basic_monthly.priceUsd)} USD al mes.</p>
        </div>
        <div className={styles.heroPhoto}>
          <Image src={portrait} alt="Retrato de Hellen sonriendo" sizes="(min-width: 1024px) 440px, 90vw" placeholder="blur" priority />
        </div>
      </section>

      {/* 02 · ¿Qué necesitas hoy? */}
      <section id="que-necesitas" className={styles.bandSoft} aria-labelledby="necesitas-titulo">
        <div className="container">
          <SectionHead eyebrow="Explorar" id="necesitas-titulo" title="¿Qué necesitas hoy?" text="Elige un espacio. En cada uno hay una meditación gratuita para empezar." />
          <ul className={styles.needs}>
            {SPACES.map((s) => (
              <li key={s.slug}>
                <Link className={styles.need} href={`/espacios/${s.slug}`}>
                  <ToneArt tone={s.tone} className={styles.needArt} />
                  <h3>{s.need}</h3>
                  <p>{s.line}</p>
                  <span className={styles.needMeta}>
                    {countOf(s.group) === 1 ? "1 meditación · gratis" : `${countOf(s.group)} meditaciones · 1 gratis`}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
          <Link className={styles.breathCard} href={`/espacios/${BREATHING_SPACE.slug}`}>
            <span className={styles.breathOrb} aria-hidden="true" />
            <span>
              <strong>Espacio para respirar</strong>
              <span>
                {BREATHINGS.length} respiraciones guiadas · la respiración cuadrada es gratis
              </span>
            </span>
          </Link>
        </div>
      </section>

      {/* 03 · Experiencia gratuita */}
      <section id="gratis" className={`container ${styles.section} ${styles.narrow}`} aria-labelledby="gratis-titulo">
        <SectionHead eyebrow="Prueba antes de comprar" id="gratis-titulo" title="Escucha la voz de Hellen" text="Sin tarjeta ni registro. Si te hace bien, con un plan se abre todo." />
        <FreeTrial
          meditation={{ id: trial.id, n: trial.n, group: trial.group, end: trial.end, a: trial.a, top: trial.top, bot: trial.bot, ch: trial.ch, ln: trial.ln, env: trial.env, sug: trial.sug, music: trial.music }}
        />
      </section>

      {/* 04 · Descubre la plataforma: real captures (see PLATFORM below) */}
      <section id="plataforma" className={styles.band} aria-labelledby="plataforma-titulo">
        <div className="container">
          <SectionHead eyebrow="Así se ve por dentro" id="plataforma-titulo" title="Descubre la plataforma" />
          <ul className={styles.platform}>
            {PLATFORM.map((p) => (
              <li key={p.src}>
                <figure>
                  <Image src={p.src} alt={p.alt} width={p.w} height={p.h} sizes="(min-width: 1024px) 380px, 90vw" />
                  <figcaption>
                    <strong>{p.title}</strong> {p.text}
                  </figcaption>
                </figure>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* 05 · Planes */}
      <section id="planes" className={styles.bandSoft} aria-labelledby="planes-titulo">
        <div className={`container ${styles.narrow}`}>
          <SectionHead eyebrow="Planes" id="planes-titulo" title="Elige cómo quieres acompañarte" text="Todas las meditaciones, respiraciones y sonidos, y una meditación nueva cada semana." />
          <Plans />
        </div>
      </section>

      {/* 06 · Tienda de experiencias */}
      <section id="tienda" className={`container ${styles.section} ${styles.narrow}`} aria-labelledby="tienda-titulo">
        <SectionHead eyebrow="Sin suscripción" id="tienda-titulo" title="Tienda de experiencias" text="Compras individuales, sin necesidad de un plan." />
        <ul className={styles.store}>
          {store.map((item) => {
            const href = item.service ? checkoutHref(SERVICES[item.service], "") : "";
            return (
              <li key={item.key} className={styles.storeItem}>
                <ToneArt tone={item.tone} className={styles.storeArt} />
                <h3>{item.title}</h3>
                <p>{item.line}</p>
                <p className={styles.storePrice}>{formatUsd(item.priceUsd)} USD</p>
                {href ? (
                  <a className={buttons.primary} href={href}>
                    {item.cta}
                  </a>
                ) : (
                  <span className={buttons.outline} aria-disabled="true">
                    Muy pronto
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      </section>

      {/* 07 · Conoce a Hellen */}
      <section id="hellen" className={styles.bandWarm} aria-labelledby="hellen-titulo">
        <div className={`container ${styles.about}`}>
          <div className={styles.portrait}>
            <Image src={bowls} alt="Hellen meditando junto a cuencos tibetanos" sizes="(min-width: 1024px) 380px, 90vw" placeholder="blur" />
          </div>
          <div className={styles.aboutText}>
            <span className="eyebrow">La voz que te acompaña</span>
            <h2 id="hellen-titulo">Conoce a Hellen</h2>
            <p className={styles.role}>Profesora de yoga y sonoterapeuta</p>
            <p>
              Hubo una época en la que me enfermé muchísimo. Por más que lo intentaba, no lograba sentirme bien, ni en el cuerpo
              ni en el alma.
            </p>
            <p>
              En ese camino empecé a crear mis propias meditaciones: para liberar las emociones que llevaba guardadas, para
              calmar mi sistema nervioso y para volver a vivir en coherencia, con lo que siento, lo que pienso y lo que hago
              caminando en la misma dirección.
            </p>
            <p>
              Lo que nació de una necesidad se convirtió en mi camino de crecimiento. Hoy las comparto contigo, para que tú
              también tengas un lugar al que volver cada vez que lo necesites.
            </p>
          </div>
        </div>
      </section>

      {/* 08 · Testimonios */}
      <section id="testimonios" className={`container ${styles.section} ${styles.narrow}`} aria-labelledby="testimonios-titulo">
        <SectionHead eyebrow="Experiencias reales" id="testimonios-titulo" title="Lo que dicen quienes ya lo vivieron" />
        <ul className={styles.quotes}>
          {TESTIMONIALS.filter((t) => t.visible).map((t) => (
            <li key={t.who}>
              <blockquote>
                <p>«{t.text}»</p>
                <footer>{t.who}</footer>
              </blockquote>
            </li>
          ))}
        </ul>
      </section>

      {/* Free gift with email: hidden (config/landing.ts) */}
      {LANDING.gift ? (
        <section id="regalo" className={styles.band} aria-labelledby="regalo-titulo">
          <div className={`container ${styles.narrow}`}>
            <SectionHead eyebrow="Un regalo para ti" id="regalo-titulo" title="Empieza gratis: una respiración y una meditación" text="Déjame tu correo y te abro las dos ahora mismo." />
            <GiftSection initialUnlocked={access.gift} />
          </div>
        </section>
      ) : null}

      {/* 09 · Preguntas frecuentes */}
      {LANDING.faq ? (
        <section id="preguntas" className={styles.bandWarm} aria-labelledby="faq-titulo">
          <div className={`container ${styles.faqWrap}`}>
            <h2 id="faq-titulo" className={styles.centerTitle}>
              Preguntas frecuentes
            </h2>
            <dl className={styles.faq}>
              {FAQ.map(({ q, a }) => (
                <div key={q}>
                  <dt>{q}</dt>
                  <dd>{a}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>
      ) : null}

      {/* 10 · Última llamada */}
      <section className={`container ${styles.section} ${styles.closing}`} aria-labelledby="cierre-titulo">
        <h2 id="cierre-titulo">Un lugar para volver a ti, cada vez que lo necesites</h2>
        <p className="lead">Empieza hoy con una meditación gratuita, o ábrelo todo con un plan.</p>
        <div className={styles.ctas}>
          <a className={buttons.primary} href="#que-necesitas">
            Comienza tu viaje
          </a>
          <a className={buttons.outline} href="#planes">
            Ver los planes
          </a>
        </div>
      </section>
    </>
  );
}

/** Real screenshots of the product (PDF: "no usar maquetas como si fueran capturas reales"). */
const PLATFORM = [
  { src: "/images/plataforma/espacio.png", w: 1280, h: 860, title: "Cada espacio,", text: "con sus meditaciones, su escena y la voz de Hellen.", alt: "Un espacio de meditación con el reproductor y la lista de meditaciones" },
  { src: "/images/plataforma/respirar.png", w: 1280, h: 860, title: "El círculo de respiración,", text: "que crece y se encoge contigo.", alt: "El reproductor de respiraciones con su círculo" },
  { src: "/images/plataforma/movil.png", w: 780, h: 1500, title: "En tu celular,", text: "a tu ritmo, cuando lo necesites.", alt: "Un espacio de meditación visto en el celular" },
];
