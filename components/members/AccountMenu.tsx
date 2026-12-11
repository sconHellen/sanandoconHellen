"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { UserIcon } from "@/components/icons";
import styles from "./AccountMenu.module.css";

export interface AccountLink {
  href: string;
  label: string;
}

/**
 * The person button beside «Salir» (decision of 2026-12-11): who is signed in and the way to
 * their account — data, membership (with a plan), forms (with personalised meditations) and
 * security. Closes with Escape, a click outside or after choosing.
 */
export function AccountMenu({ name, email, links }: { name: string | null; email: string; links: AccountLink[] }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const menuId = useId();

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        button.current?.focus();
      }
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div className={styles.wrap} ref={box}>
      <button
        ref={button}
        type="button"
        className={styles.trigger}
        aria-expanded={open}
        aria-controls={menuId}
        aria-label="Mi cuenta"
        onClick={() => setOpen((v) => !v)}
      >
        <UserIcon />
      </button>
      <div id={menuId} className={styles.panel} hidden={!open}>
        <p className={styles.who}>
          {name ? <b>{name}</b> : null}
          <span>{email}</span>
        </p>
        <nav aria-label="Mi cuenta">
          <ul>
            {links.map((l) => (
              <li key={l.href}>
                <Link href={l.href} onClick={() => setOpen(false)}>
                  {l.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </div>
    </div>
  );
}
