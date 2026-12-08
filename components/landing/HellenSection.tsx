import Image from "next/image";
import { Allura } from "next/font/google";
import bowls from "@/public/images/hellen-cuencos-arco.jpg";
import styles from "./HellenSection.module.css";

// Handwritten signature only (self-hosted by next/font, loaded with this section).
const allura = Allura({ subsets: ["latin"], weight: "400", display: "swap" });

/** "Conoce a Hellen" on a night sky (Hellen's proposal of 2026-12-08). */
export function HellenSection() {
  return (
    <section id="hellen" className={styles.sky} aria-labelledby="hellen-titulo">
      <div className={styles.inner}>
        <div className={styles.photoCol}>
          <div className={styles.halo} aria-hidden="true" />
          <div className={styles.frame}>
            <Image src={bowls} alt="Hellen tocando cuencos tibetanos" sizes="(min-width: 1024px) 400px, 90vw" placeholder="blur" className={styles.photo} />
          </div>
          <div className={styles.pill}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
              <path d="M4 11h16a8 7 0 0 1-16 0zM9 20h6M12 18v2" />
            </svg>
            <span>Cuencos tibetanos traídos de Nepal</span>
          </div>
        </div>

        <div className={styles.text}>
          <span className={styles.eyebrow}>La voz que te acompaña</span>
          <h2 id="hellen-titulo">Conoce a Hellen</h2>
          <ul className={styles.chips} aria-label="Sobre Hellen">
            <li className={styles.gold}>Profesora de yoga</li>
            <li className={styles.rose}>Sonoterapeuta certificada en Ecuador</li>
            <li className={styles.lilac}>Desde Costa Rica</li>
          </ul>
          <p className={styles.lead}>Antes de acompañarte, también necesité encontrar mi propia calma.</p>
          <p className={styles.strong}>
            Hola, soy Hellen. Soy costarricense, ingeniera industrial de profesión, profesora de yoga y sonoterapeuta certificada en Ecuador.
          </p>
          <p>
            Durante muchos años viví entre responsabilidades, metas y expectativas, hasta que la vida me llevó a reconocer que también
            necesitaba aprender a cuidarme.
          </p>
          <p>
            Atravesé una etapa en la que mi salud física y emocional se vio profundamente afectada. Hubo días en los que, por más que lo
            intentaba, no conseguía sentirme bien. Fue entonces cuando encontré en la meditación, la respiración consciente y el sonido un
            espacio para escucharme, comprenderme y volver a conectar conmigo.
          </p>
          <p>Comencé a crear mis propias meditaciones, no con la intención de venderlas, sino porque yo misma necesitaba escucharlas.</p>
          <p>
            Mi camino me llevó hasta Ecuador, donde me certifiqué como sonoterapeuta y profundicé en el arte del sonido. Hoy trabajo con
            cuencos tibetanos traídos de Nepal, cuyos sonidos grabo personalmente para crear experiencias auténticas, íntimas y llenas de
            intención.
          </p>
          <p className={styles.strong}>
            Así nació <strong>Sanando con Hellen</strong>: del deseo de compartir contigo aquello que un día me acompañó a mí.
          </p>
          <blockquote className={styles.quote}>
            <p>No necesitas tener todo resuelto para comenzar. Solo necesitas regalarte un momento para ti.</p>
          </blockquote>
          <div className={styles.end}>
            <a className={styles.cta} href="#gratis">
              Escucha una meditación gratis
            </a>
            <span className={`${styles.signature} ${allura.className}`}>Con amor, Hellen</span>
          </div>
        </div>
      </div>
    </section>
  );
}
