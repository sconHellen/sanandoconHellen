import { Brand } from "./Brand";
import Link from "next/link";
import { ThemeToggle } from "./ThemeToggle";
import styles from "./MarketingHeader.module.css";

const NAV = [
  { href: "/#que-incluye", label: "Meditaciones" },
  { href: "/#respiraciones", label: "Respiraciones" },
  { href: "/#planes", label: "Planes" },
  { href: "/#uno-a-uno", label: "1 a 1" },
];

const MEMBER_NAV = [
  { href: "/miembros#meditaciones", label: "Meditaciones" },
  { href: "/miembros#respiraciones", label: "Respiraciones" },
  { href: "/miembros#sonidos", label: "Sonidos" },
  { href: "/miembros#mi-plan", label: "Mi plan" },
];

/**
 * Header shared by the landing and the personal page (same look). On small screens the nav
 * collapses into a native <details> menu (no JS). Members get their sections and a sign-out
 * button (passed in, so this component stays free of server actions).
 */
export function MarketingHeader({ member }: { member?: { signOut: React.ReactNode } }) {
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
          <ThemeToggle />
          {member ? (
            <span className={styles.exitWide}>{member.signOut}</span>
          ) : (
            <Link href="/acceso/entrar" className={styles.enter}>
              Entrar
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
                    <Link href="/acceso/entrar">Entrar a mi espacio</Link>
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
