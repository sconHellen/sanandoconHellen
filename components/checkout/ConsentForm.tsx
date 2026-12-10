"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { startCheckout, type ConsentState } from "@/app/(marketing)/antes-de-pagar/actions";
import { checkoutView, type CheckKey, type CheckoutItem } from "@/lib/checkout/consent";
import styles from "./ConsentForm.module.css";

const legal = (href: string, label: string) => (
  <a href={href} target="_blank" rel="noopener">
    {label}
  </a>
);

const LABELS: Record<CheckKey, React.ReactNode> = {
  age: "Soy mayor de 18 años.",
  health: (
    <>
      Entiendo que las meditaciones y respiraciones son prácticas de bienestar y acompañamiento, y que{" "}
      <b>no sustituyen la atención médica ni psicológica</b>.
    </>
  ),
  terms: (
    <>
      He leído y acepto los {legal("/legal/terminos", "Términos")}, el {legal("/legal/salud", "Aviso de salud")} y la{" "}
      {legal("/legal/privacidad", "Política de privacidad")}.
    </>
  ),
  withdrawal: (
    <>
      Quiero acceder al contenido de inmediato y entiendo que, al empezar a usarlo, renuncio al derecho de desistimiento de 14 días.
      Mantengo la {legal("/legal/garantia", "garantía de 7 días")}.
    </>
  ),
};

const CUSTOM_HEALTH = "Entiendo que mi meditación es de bienestar y no sustituye un tratamiento médico ni psicológico.";

/**
 * The consent form before Hotmart (Hellen's design of 2026-12-10). Used inside the dialog that
 * the plan buttons open and on its own page (/antes-de-pagar/<item>) when there is no JavaScript.
 */
export function ConsentForm({ item, onBack, titleId }: { item: CheckoutItem; onBack?: () => void; titleId: string }) {
  // Its own page has no other heading: the title is the h1 there, an h2 in the dialog.
  const Title = onBack ? "h2" : "h1";
  const view = checkoutView(item);
  const [state, action, pending] = useActionState<ConsentState, FormData>(startCheckout, {});
  const [ticked, setTicked] = useState<Set<CheckKey>>(new Set());
  const all = view.checks.every((k) => ticked.has(k));
  const toggle = (k: CheckKey, on: boolean) =>
    setTicked((prev) => {
      const next = new Set(prev);
      if (on) next.add(k);
      else next.delete(k);
      return next;
    });

  return (
    <form action={action} className={styles.modal}>
      <input type="hidden" name="item" value={item} />
      <span className={styles.eyebrow}>{view.eyebrow}</span>
      <Title id={titleId} className={styles.title}>
        {view.title}
      </Title>
      <p className={styles.sum}>
        <span>{view.summary}</span>
        <b>{view.price}</b>
      </p>
      <fieldset className={styles.checks}>
        <legend className="visually-hidden">Confirma para continuar</legend>
        {view.checks.map((k) => (
          <label key={k} className={styles.ck}>
            <input type="checkbox" name={k} required onChange={(e) => toggle(k, e.currentTarget.checked)} />
            <span>{k === "health" && view.kind === "custom" ? CUSTOM_HEALTH : LABELS[k]}</span>
          </label>
        ))}
      </fieldset>
      {view.kind === "custom" ? (
        <p className={styles.card}>
          <span aria-hidden="true">🤍</span>
          <span>
            Si ahora mismo te sientes en crisis o piensas en hacerte daño, por favor contacta a los servicios de emergencia de tu país.
            Una meditación puede acompañarte, pero ese momento merece ayuda inmediata.
          </span>
        </p>
      ) : null}
      {state.error ? (
        <p className={styles.error} role="alert">
          {state.error}
        </p>
      ) : null}
      <button type="submit" className={styles.pay} aria-disabled={!all || pending} disabled={pending}>
        {pending ? "Un momento…" : view.cta}
      </button>
      <p className={styles.small}>{view.note}</p>
      {onBack ? (
        <button type="button" className={styles.back} onClick={onBack}>
          Volver a los planes
        </button>
      ) : (
        <Link className={styles.back} href="/#planes">
          Volver a los planes
        </Link>
      )}
    </form>
  );
}
