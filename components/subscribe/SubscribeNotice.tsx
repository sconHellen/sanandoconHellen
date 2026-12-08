"use client";

import { useEffect, useId, useRef } from "react";
import buttons from "@/components/Button.module.css";
import { LockIcon } from "@/components/icons";
import styles from "./SubscribeNotice.module.css";

/**
 * Gentle reminder shown when someone taps something that needs a plan (a locked meditation,
 * breathing or sound). It never blocks the page: "Ahora no" closes it and keeps the person
 * where they were.
 */
export function SubscribeNotice({
  open,
  onClose,
  what,
  plansHref = "/#planes",
  onPlans,
}: {
  open: boolean;
  onClose: () => void;
  /** What was tapped, e.g. "Esta meditación" or "Esa música". */
  what: string;
  plansHref?: string;
  /** Extra step before going to the plans (e.g. closing the dialog the player lives in). */
  onPlans?: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const uid = useId(); // several notices can live on one page

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      className={styles.notice}
      aria-labelledby={`${uid}-titulo`}
      aria-describedby={`${uid}-texto`}
      onClose={onClose}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose(); // click on the backdrop
      }}
    >
      <div className={styles.body}>
        <span className={styles.icon} aria-hidden="true">
          <LockIcon size={22} />
        </span>
        <h2 id={`${uid}-titulo`}>{what} es parte de los planes</h2>
        <p id={`${uid}-texto`}>
          Suscríbete a cualquiera de los planes para abrir todas las meditaciones, respiraciones y músicas. Cada mes se suman
          meditaciones y respiraciones nuevas.
        </p>
        <div className={styles.actions}>
          <a className={buttons.primary} href={plansHref} onClick={() => (onClose(), onPlans?.())}>
            Ver los planes
          </a>
          <button type="button" className={buttons.outline} onClick={onClose}>
            Ahora no
          </button>
        </div>
      </div>
    </dialog>
  );
}
