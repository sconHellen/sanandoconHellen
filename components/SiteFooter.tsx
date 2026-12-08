import Link from "next/link";
import { SOCIAL } from "@/config/contact";
import { STORE } from "@/config/store";
import styles from "./SiteFooter.module.css";

const EXPLORE = [
  { href: "/#que-necesitas", label: "¿Qué necesitas hoy?" },
  { href: "/espacios/respirar", label: "Espacio para respirar" },
  { href: "/miembros", label: "Mi espacio" },
  { href: "/miembros#mi-plan", label: "Mi plan" },
];

const LANDING = [
  { href: "/#que-necesitas", label: "¿Qué necesitas hoy?" },
  { href: "/espacios/respirar", label: "Espacio para respirar" },
  { href: "/#planes", label: "Planes" },
  ...(STORE.some((i) => i.visible) ? [{ href: "/#tienda", label: "Tienda de experiencias" }] : []),
  { href: "/miembros", label: "Mi espacio" },
];

export function SiteFooter({ variant }: { variant: "marketing" | "members" }) {
  const links = variant === "members" ? EXPLORE : LANDING;
  return (
    <footer className={styles.footer}>
      <div className={`container ${styles.top}`}>
        <div className={styles.about}>
          <span className={styles.name}>Sanando con Hellen</span>
          <span>Un espacio de calma para respirar, sanar y volver a ti.</span>
        </div>
        <div className={styles.columns}>
          <nav aria-label="Explora" className={styles.column}>
            <span className={styles.heading}>Explora</span>
            {links.map((l) =>
              l.href.startsWith("#") ? (
                <a key={l.href} href={l.href}>{l.label}</a>
              ) : (
                <Link key={l.href} href={l.href}>{l.label}</Link>
              ),
            )}
          </nav>
          <nav aria-label="Redes sociales" className={styles.column}>
            <span className={styles.heading}>Sígueme</span>
            {SOCIAL.map((s) => (
              <a key={s.name} href={s.href} target="_blank" rel="noopener noreferrer me">
                {s.name}
              </a>
            ))}
          </nav>
        </div>
      </div>
      <div className={`container ${styles.bottom}`}>
        © {new Date().getFullYear()} Sanando con Hellen · Todos los derechos reservados · Contenido solo para uso personal: no
        se permite grabarlo, copiarlo ni compartirlo. Este contenido no sustituye la atención médica o psicológica profesional.
        {variant === "marketing" ? " · Pagos seguros con Hotmart" : null}
      </div>
    </footer>
  );
}
