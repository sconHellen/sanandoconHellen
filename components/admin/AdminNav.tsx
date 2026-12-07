"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import styles from "@/components/MemberTabs.module.css";

const ITEMS = [
  { href: "/admin", label: "Resumen" },
  { href: "/admin/personas", label: "Personas" },
  { href: "/admin/suscripciones", label: "Suscripciones" },
  { href: "/admin/personalizadas", label: "Personalizadas" },
  { href: "/admin/pedidos", label: "Pedidos" },
  { href: "/admin/hotmart", label: "Hotmart" },
  { href: "/admin/regalo", label: "Regalo" },
  { href: "/admin/actividad", label: "Actividad" },
  { href: "/admin/seguridad", label: "Seguridad" },
] as const;

export function AdminNav() {
  const path = usePathname();
  return (
    <nav aria-label="Administración" className={styles.tabs}>
      <ul>
        {ITEMS.map((i) => {
          const active = i.href === "/admin" ? path === "/admin" : path.startsWith(i.href);
          return (
            <li key={i.href}>
              <Link href={i.href} className={styles.tab} aria-current={active ? "page" : undefined}>
                {i.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
