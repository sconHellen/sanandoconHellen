import type { Metadata } from "next";
import Link from "next/link";
import buttons from "@/components/Button.module.css";
import { Catalog } from "@/components/landing/Catalog";
import { getViewerAccess } from "@/lib/media/viewer";
import styles from "../espacios.module.css";

export const metadata: Metadata = {
  title: "Espacio para respirar · Respiraciones guiadas",
  description: "22 respiraciones guiadas por Hellen. La respiración cuadrada es gratuita, sin registro.",
  alternates: { canonical: "/espacios/respirar" },
};

export default async function BreathingSpace() {
  const access = await getViewerAccess();
  return (
    <div className={`container ${styles.page}`}>
      <nav aria-label="Ruta" className={styles.crumbs}>
        <Link href="/#que-necesitas">¿Qué necesitas hoy?</Link> · Respirar
      </nav>
      <header className={styles.intro}>
        <span className="eyebrow">Espacio para respirar</span>
        <h1>Tu respiración es tu ancla</h1>
        <p className="lead">
          Sigue el círculo: cuando crece, inhala; cuando se queda quieto, sostén; cuando se encoge, exhala despacio.{" "}
          {access.breathing ? "Todas abiertas con tu plan." : "La respiración cuadrada es gratuita, sin registro."}
        </p>
      </header>
      <Catalog initialAccess={access} show="breathings" />
      {access.breathing ? null : (
        <p className={styles.center}>
          <a className={buttons.primary} href="/#planes">
            Desbloquea las 22 respiraciones
          </a>
        </p>
      )}
    </div>
  );
}
