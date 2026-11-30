import { Brand } from "@/components/Brand";
import buttons from "@/components/Button.module.css";
import { ThemeToggle } from "@/components/ThemeToggle";
import { AdminNav } from "@/components/admin/AdminNav";
import { requireAdmin } from "@/lib/admin/session";
import { adminSignOut } from "../actions";
import styles from "./panel.module.css";

// Every page and action also calls requireAdmin() (layouts are not re-run on client navigation).
export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  const admin = await requireAdmin();
  return (
    <>
      <header className={styles.header}>
        <div className={`container ${styles.top}`}>
          <Brand href="/admin" />
          <div className={styles.who}>
            <span className={styles.email}>{admin.email}</span>
            <ThemeToggle />
            <form action={adminSignOut}>
              <button type="submit" className={`${buttons.outline} ${buttons.small}`}>
                Salir
              </button>
            </form>
          </div>
        </div>
        <div className="container">
          <AdminNav />
        </div>
      </header>
      <main id="contenido" className={`container ${styles.main}`}>
        {children}
      </main>
    </>
  );
}
