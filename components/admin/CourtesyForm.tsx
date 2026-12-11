"use client";

import Link from "next/link";
import { useActionState } from "react";
import { grantCourtesyAction, type CourtesyState } from "@/app/admin/actions";
import { PREMIUM_PER_YEAR } from "@/lib/custom-meditation/allowance";
import buttons from "@/components/Button.module.css";
import styles from "@/app/admin/(panel)/panel.module.css";

export function CourtesyForm({ email = "" }: { email?: string }) {
  const [state, action, pending] = useActionState(grantCourtesyAction, { status: "idle" } as CourtesyState);
  return (
    <form action={action} className={styles.courtesy}>
      <label className={styles.field}>
        Correo
        <input name="email" type="email" required defaultValue={email} readOnly={Boolean(email)} autoComplete="off" />
      </label>
      {email ? null : (
        <label className={styles.field}>
          Nombre (opcional)
          <input name="name" type="text" maxLength={80} autoComplete="off" />
        </label>
      )}
      <label className={styles.field}>
        Plan
        <select name="plan" defaultValue="premium_yearly">
          <option value="basic_monthly">Bienestar mensual</option>
          <option value="basic_yearly">Bienestar anual</option>
          <option value="premium_yearly">Premium anual · {PREMIUM_PER_YEAR} meditaciones personalizadas</option>
        </select>
      </label>
      <label className={styles.field}>
        Duración
        <select name="days" defaultValue="30">
          <option value="7">7 días</option>
          <option value="30">30 días</option>
          <option value="90">3 meses</option>
          <option value="365">1 año</option>
        </select>
      </label>
      <label className={styles.checkRow}>
        <input type="checkbox" name="send" defaultChecked /> Enviarle el enlace de acceso
      </label>
      <button type="submit" className={`${buttons.primary} ${buttons.small}`} disabled={pending}>
        Dar acceso de cortesía
      </button>
      {state.message ? (
        <p role={state.status === "error" ? "alert" : "status"} className={state.status === "error" ? styles.alert : styles.muted}>
          {state.message}{" "}
          {state.status === "done" && state.userId && !email ? <Link href={`/admin/personas/${state.userId}`}>Ver ficha</Link> : null}
        </p>
      ) : null}
    </form>
  );
}
