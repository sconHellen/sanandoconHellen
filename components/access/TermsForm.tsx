"use client";

import Link from "next/link";
import { useActionState } from "react";
import { acceptTerms, type TermsState } from "@/app/acceso/actions";
import buttons from "@/components/Button.module.css";
import styles from "@/app/acceso/acceso.module.css";

const DOCS = [
  { name: "terms", label: "Acepto los", link: "/legal/terminos", title: "términos y condiciones" },
  { name: "privacy", label: "He leído y acepto la", link: "/legal/privacidad", title: "política de privacidad" },
  { name: "cookies", label: "Acepto la", link: "/legal/cookies", title: "política de cookies" },
] as const;

/** Unticked boxes; the server checks all three again before saving (brief §8.1.3). */
export function TermsForm({ pending: kinds }: { pending: string[] }) {
  const [state, action, pending] = useActionState(acceptTerms, {} as TermsState);
  return (
    <form action={action} className={styles.form}>
      {DOCS.filter((d) => kinds.includes(d.name)).map((d) => (
        <label key={d.name} className={styles.check}>
          <input type="checkbox" name={d.name} required />
          <span>
            {d.label}{" "}
            <Link href={d.link} target="_blank">
              {d.title}
            </Link>
          </span>
        </label>
      ))}
      {state.error ? (
        <p className={styles.error} role="alert">
          {state.error}
        </p>
      ) : null}
      <button className={buttons.primary} type="submit" disabled={pending}>
        Aceptar y continuar
      </button>
    </form>
  );
}
