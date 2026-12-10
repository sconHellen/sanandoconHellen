"use client";

import { useEffect, useId, useRef, useState } from "react";
import styles from "./PracticeNotice.module.css";

export interface NoticeContent {
  eyebrow: string;
  title: string;
  text: string;
  icon?: string;
  /** Link to the health notice (intense breathings). */
  healthLink?: boolean;
  /** "No volver a mostrar en esta práctica" (gentle breathing notice only). */
  hideable?: boolean;
  confirm: string;
  /** "Elegir una práctica más suave": a way out instead of starting. */
  softer?: boolean;
}

/**
 * A short care notice right before a practice starts (Hellen's design of 2026-12-10). Starting
 * happens in the confirm click, so audio may play (it is still the person's gesture).
 */
export function PracticeNotice({
  content,
  onConfirm,
  onClose,
}: {
  content: NoticeContent | null;
  onConfirm: (hide: boolean) => void;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [hide, setHide] = useState(false);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (content && !d.open) {
      setHide(false);
      d.showModal?.();
    } else if (!content && d.open) d.close();
  }, [content]);

  return (
    <dialog ref={ref} className={styles.dialog} aria-labelledby={titleId} onClose={onClose} onClick={(e) => e.target === e.currentTarget && ref.current?.close()}>
      {content ? (
        <div className={styles.phone}>
          <span className={styles.eyebrow}>{content.eyebrow}</span>
          <h2 id={titleId} className={styles.title}>
            {content.title}
          </h2>
          <div className={styles.card}>
            {content.icon ? <span aria-hidden="true">{content.icon}</span> : null}
            <span className={styles.cardText}>
              <span>{content.text}</span>
              {content.healthLink ? (
                <a href="/legal/salud" target="_blank" rel="noopener">
                  Leer el Aviso de salud
                </a>
              ) : null}
            </span>
          </div>
          {content.hideable ? (
            <label className={styles.ck}>
              <input type="checkbox" checked={hide} onChange={(e) => setHide(e.currentTarget.checked)} />
              <span>No volver a mostrar en esta práctica</span>
            </label>
          ) : null}
          <button type="button" className={styles.go} onClick={() => onConfirm(hide)} autoFocus>
            {content.confirm}
          </button>
          {content.softer ? (
            <button type="button" className={styles.back} onClick={() => ref.current?.close()}>
              Elegir una práctica más suave
            </button>
          ) : (
            <button type="button" className={styles.back} onClick={() => ref.current?.close()}>
              Ahora no
            </button>
          )}
        </div>
      ) : null}
    </dialog>
  );
}
