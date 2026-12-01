import type { Metadata } from "next";
import { Catalog } from "@/components/landing/Catalog";
import { requireMember } from "@/lib/auth/session";
import { getViewerAccess } from "@/lib/media/viewer";
import styles from "../members.module.css";

export const metadata: Metadata = { title: "Respiraciones conscientes" };

export default async function BreathingTab() {
  await requireMember();
  const access = await getViewerAccess();
  return (
    <>
      <header className={styles.intro}>
        <span className="eyebrow">Respiraciones conscientes</span>
        <h1>Tu respiración es tu ancla</h1>
        <p className="lead">
          Sigue el círculo: cuando crece, inhala; cuando se queda quieto, sostén; cuando se encoge, exhala despacio. Unos minutos
          bastan para volver al presente.
        </p>
      </header>
      <div style={{ marginTop: 40 }}>
        <Catalog initialAccess={access} show="breathings" />
      </div>
    </>
  );
}
