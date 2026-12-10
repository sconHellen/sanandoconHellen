"use client";

import { useEffect, useRef } from "react";
import { confirmAccess } from "@/app/acceso/actions";
import buttons from "@/components/Button.module.css";
import styles from "@/app/acceso/acceso.module.css";

/**
 * Opening the emailed link enters at once: the browser submits this form by itself. Mail
 * scanners that only fetch the page run no JavaScript, so they do not spend the link; without
 * JavaScript the button does the same.
 */
export function AutoEnter({ token }: { token: string }) {
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => {
    form.current?.requestSubmit();
  }, []);
  return (
    <form ref={form} action={confirmAccess} className={styles.form}>
      <input type="hidden" name="token" value={token} />
      <button className={buttons.primary} type="submit">
        Entrar a mi espacio
      </button>
    </form>
  );
}
