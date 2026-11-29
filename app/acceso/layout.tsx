import type { Metadata } from "next";
import { Brand } from "@/components/Brand";
import { ThemeToggle } from "@/components/ThemeToggle";
import styles from "./acceso.module.css";

// Access screens carry one-time tokens in the URL: never index, never leak the URL.
export const metadata: Metadata = {
  robots: { index: false, follow: false, nocache: true },
  referrer: "no-referrer",
};

export default function AccessLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <header className={styles.header}>
        <div className={`container ${styles.top}`}>
          <Brand href="/" />
          <ThemeToggle />
        </div>
      </header>
      <main id="contenido" className={`container ${styles.main}`}>
        <div className={styles.card}>{children}</div>
      </main>
    </>
  );
}
