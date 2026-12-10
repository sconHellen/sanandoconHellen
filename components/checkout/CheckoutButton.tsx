"use client";

import { useId, useRef, useState } from "react";
import type { CheckoutItem } from "@/lib/checkout/consent";
import { ConsentForm } from "./ConsentForm";
import styles from "./ConsentForm.module.css";

/**
 * A plan or personalised-meditation button: opens "Antes de continuar" instead of going straight
 * to Hotmart. Without JavaScript the link opens the same form on its own page.
 */
export function CheckoutButton({ item, label, className }: { item: CheckoutItem; label: string; className: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  // The form is only rendered once opened: no hidden headings or fields in the landing.
  const [open, setOpen] = useState(false);
  return (
    <>
      <a
        className={className}
        href={`/antes-de-pagar/${item}`}
        onClick={(e) => {
          if (!dialog.current?.showModal) return;
          e.preventDefault();
          setOpen(true);
          dialog.current.showModal();
        }}
      >
        {label}
      </a>
      <dialog ref={dialog} className={styles.dialog} aria-labelledby={titleId} onClose={() => setOpen(false)} onClick={(e) => e.target === e.currentTarget && dialog.current?.close()}>
        {open ? <ConsentForm item={item} titleId={titleId} onBack={() => dialog.current?.close()} /> : null}
      </dialog>
    </>
  );
}
