"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { ThemeToggle } from "@/components/ThemeToggle";
import { AdminIcon } from "./AdminIcons";
import { ADMIN_NAV_COOKIE } from "@/lib/admin/nav";
import styles from "./AdminShell.module.css";

const ITEMS = [
  { href: "/admin", label: "Resumen", icon: "resumen" },
  { href: "/admin/personas", label: "Personas", icon: "personas" },
  { href: "/admin/suscripciones", label: "Suscripciones", icon: "suscripciones" },
  { href: "/admin/personalizadas", label: "Personalizadas", icon: "personalizadas" },
  { href: "/admin/pedidos", label: "Pedidos", icon: "pedidos" },
  { href: "/admin/hotmart", label: "Hotmart", icon: "hotmart" },
  { href: "/admin/gratis", label: "Gratis", icon: "gratis" },
  { href: "/admin/regalo", label: "Regalo", icon: "regalo" },
  { href: "/admin/historico", label: "Histórico", icon: "historico" },
  { href: "/admin/actividad", label: "Actividad", icon: "actividad" },
  { href: "/admin/seguridad", label: "Seguridad", icon: "seguridad" },
] as const;

/**
 * Admin layout: side menu with icons. On wide screens the toggle folds it to an icon rail
 * (remembered in a cookie, so the server paints it right); on phones it is a drawer.
 */
export function AdminShell({
  name,
  email,
  initialCollapsed,
  signOut,
  children,
}: {
  name: string | null;
  email: string;
  initialCollapsed: boolean;
  signOut: () => Promise<void>;
  children: React.ReactNode;
}) {
  const path = usePathname();
  const [collapsed, setCollapsed] = useState(initialCollapsed);
  const [drawer, setDrawer] = useState(false);
  const [mobile, setMobile] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia("(max-width: 767px)");
    const update = () => setMobile(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  // The drawer closes when a page is chosen or with Escape.
  useEffect(() => setDrawer(false), [path]);
  useEffect(() => {
    if (!drawer) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setDrawer(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [drawer]);

  function toggle() {
    if (mobile) {
      setDrawer((d) => !d);
      return;
    }
    const next = !collapsed;
    setCollapsed(next);
    const secure = window.location.protocol === "https:" ? "; Secure" : "";
    document.cookie = `${ADMIN_NAV_COOKIE}=${next ? "collapsed" : "open"}; Path=/admin; Max-Age=31536000; SameSite=Lax${secure}`;
  }

  const expanded = mobile ? drawer : !collapsed;
  return (
    <div className={`admin-shell ${styles.shell}`} data-collapsed={collapsed || undefined} data-drawer={drawer || undefined}>
      <aside id="admin-menu" className={styles.side} aria-label="Menú de administración">
        <Link href="/admin" className={styles.brand} title="Sanando con Hellen · Administración">
          <svg className={styles.mark} viewBox="0 0 40 40" aria-hidden="true" focusable="false">
            <path d="M20 30c-4-3-6-7-6-11 0-3 2-7 6-10 4 3 6 7 6 10 0 4-2 8-6 11z" />
            <path d="M20 30c-6 0-11-3-13-8 3-1 7-1 10 1" />
            <path d="M20 30c6 0 11-3 13-8-3-1-7-1-10 1" />
            <path d="M10 33h20" />
          </svg>
          <span className={styles.label}>
            <strong>Sanando con Hellen</strong>
            <small>Administración</small>
          </span>
        </Link>

        <nav aria-label="Administración" className={styles.nav}>
          <ul>
            {ITEMS.map((i) => {
              const active = i.href === "/admin" ? path === "/admin" : path.startsWith(i.href);
              return (
                <li key={i.href}>
                  <Link href={i.href} className={styles.item} aria-current={active ? "page" : undefined} title={collapsed && !mobile ? i.label : undefined}>
                    <AdminIcon name={i.icon} />
                    <span className={styles.label}>{i.label}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>

        <div className={styles.foot}>
          <span className={`${styles.label} ${styles.who}`} title={email}>
            <strong>{name?.trim() || email}</strong>
            {name?.trim() ? null : <>Pon tu nombre en Seguridad</>}
          </span>
          <div className={styles.footRow}>
            <ThemeToggle />
            <form action={signOut}>
              <button type="submit" className={styles.item} title={collapsed && !mobile ? "Salir" : undefined}>
                <AdminIcon name="salir" />
                <span className={styles.label}>Salir</span>
              </button>
            </form>
          </div>
        </div>
      </aside>

      {drawer ? <button type="button" className={styles.backdrop} aria-label="Cerrar menú" tabIndex={-1} onClick={() => setDrawer(false)} /> : null}

      <div className={styles.body}>
        <div className={styles.bar}>
          <button type="button" className={styles.toggle} onClick={toggle} aria-controls="admin-menu" aria-expanded={expanded} aria-label={expanded ? "Ocultar menú" : "Mostrar menú"}>
            <AdminIcon name="menu" />
          </button>
          <span className={styles.barTitle}>{ITEMS.find((i) => (i.href === "/admin" ? path === "/admin" : path.startsWith(i.href)))?.label ?? "Administración"}</span>
        </div>
        <main id="contenido" className={styles.main}>
          {children}
        </main>
      </div>
    </div>
  );
}
