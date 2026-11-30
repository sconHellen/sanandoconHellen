import { Brand } from "@/components/Brand";
import { ThemeToggle } from "@/components/ThemeToggle";
import styles from "@/app/acceso/acceso.module.css";

export default function AdminAuthLayout({ children }: { children: React.ReactNode }) {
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
