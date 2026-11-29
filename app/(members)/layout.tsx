import type { Metadata } from "next";
import { Brand } from "@/components/Brand";
import { MemberTabs } from "@/components/MemberTabs";
import { SiteFooter } from "@/components/SiteFooter";
import { ThemeToggle } from "@/components/ThemeToggle";
import buttons from "@/components/Button.module.css";
import { signOut } from "@/app/acceso/actions";
import { requireMember } from "@/lib/auth/session";
import styles from "./layout.module.css";

// The members area must never be indexed (brief §11.1). Every page also calls requireMember()
// (layouts are not re-rendered on client navigation, so the layout alone is not a guard).
export const metadata: Metadata = {
  robots: { index: false, follow: false, nocache: true },
};

export default async function MembersLayout({ children }: { children: React.ReactNode }) {
  const member = await requireMember();
  const hasPlan = member.entitlements.size > 0;
  return (
    <>
      <header className={styles.header}>
        <div className={`container ${styles.top}`}>
          <Brand href="/miembros" />
          <div className={styles.actions}>
            <ThemeToggle />
            <form action={signOut}>
              <button type="submit" className={`${buttons.outline} ${buttons.small}`}>
                Salir
              </button>
            </form>
          </div>
        </div>
        <div className="container">
          <MemberTabs />
        </div>
      </header>
      <main id="contenido" className={`container ${styles.main}`}>
        {hasPlan ? null : (
          <p className={styles.notice} role="status">
            Tu plan no está activo en este momento, así que el contenido aparece bloqueado. Puedes renovarlo desde{" "}
            <a href="/#planes">los planes</a>.
          </p>
        )}
        {children}
      </main>
      <SiteFooter variant="members" />
    </>
  );
}
