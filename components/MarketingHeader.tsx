import { Brand } from "./Brand";
import Link from "next/link";
import { ThemeToggle } from "./ThemeToggle";
import styles from "./MarketingHeader.module.css";

// Redesign 2026-12-06: Explorar · Planes · Mi espacio.
const NAV = [
  { href: "/#que-necesitas", label: "Explorar" },
  { href: "/#planes", label: "Planes" },
];

// Members stay inside their space: no link back to the public landing (decision 2026-12-08).
const MEMBER_NAV = [
  { href: "/miembros", label: "Mi espacio" },
  { href: "/miembros#mi-plan", label: "Mi plan" },
];

/**
 * Header shared by the landing and the personal page (same look). On small screens the nav
 * collapses into a native <details> menu (no JS). Members get their sections, their account
 * menu and a sign-out button (passed in, so this component stays free of server actions).
 */
export function MarketingHeader({ member }: { member?: { signOut: React.ReactNode; account?: React.ReactNode } }) {
  const nav = member ? MEMBER_NAV : NAV;
  const links = nav.map((item) => (
    <li key={item.href}>
      <a href={item.href}>{item.label}</a>
    </li>
  ));

  return (
    <header className={styles.header}>
      <div className={`container ${styles.inner}`}>
        <Brand href={member ? "/miembros" : "/"} />
        <nav aria-label="Principal" className={styles.desktopNav}>
          <ul>{links}</ul>
        </nav>
        <div className={styles.actions}>
          {member ? null : <ThemeToggle />}
          {member?.account ?? null}
          {member ? (
            <span className={styles.exitWide}>{member.signOut}</span>
          ) : (
            <Link href="/miembros" className={styles.enter}>
              Mi espacio
            </Link>
          )}
          <details className={styles.mobileMenu}>
            <summary aria-label="Abrir menú">
              <span aria-hidden="true" className={styles.burger} />
            </summary>
            <nav aria-label="Principal (móvil)">
              <ul>
                {links}
                {member ? (
                  <li className={styles.enterItem}>{member.signOut}</li>
                ) : (
                  <li className={styles.enterItem}>
                    <Link href="/miembros">Mi espacio</Link>
                  </li>
                )}
              </ul>
            </nav>
          </details>
        </div>
      </div>
    </header>
  );
}
