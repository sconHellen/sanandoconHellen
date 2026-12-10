import Link from "next/link";
import { SOCIAL, whatsappHref } from "@/config/contact";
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

/** Legal links, always at hand (Hellen's "Antes de pagar y avisos", 2026-12-10). */
const LEGAL = [
  { href: "/legal/terminos", label: "Términos y condiciones" },
  { href: "/legal/salud", label: "Aviso de salud" },
  { href: "/legal/privacidad", label: "Política de privacidad" },
  { href: "/legal/garantia", label: "Garantía y cancelación" },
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
        <nav aria-label="Legal" className={styles.legal}>
          {LEGAL.map((l) => (
            <Link key={l.href} href={l.href}>{l.label}</Link>
          ))}
          <a href={whatsappHref("Hola Hellen, tengo una consulta")} target="_blank" rel="noopener noreferrer">Contacto</a>
        </nav>
        <p className={styles.care}>
          Sanando con Hellen ofrece prácticas de bienestar y acompañamiento. No sustituye la atención médica ni psicológica
          profesional. Si estás en crisis, contacta a los servicios de emergencia de tu país.
        </p>
        <p>
          {variant === "marketing" ? "Precios en dólares (USD); Hotmart te cobra en la moneda de tu país. Pagos seguros con Hotmart. " : null}
          Contenido solo para uso personal: no se permite grabarlo, copiarlo ni compartirlo. © {new Date().getFullYear()} Sanando
          con Hellen.
        </p>
      </div>
    </footer>
  );
}
