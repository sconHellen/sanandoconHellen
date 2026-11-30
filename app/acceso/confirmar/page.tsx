import type { Metadata } from "next";
import Link from "next/link";
import buttons from "@/components/Button.module.css";
import { getDb } from "@/db/client";
import { linkIsUsable } from "@/lib/auth/service";
import { confirmAccess } from "../actions";
import styles from "../acceso.module.css";

export const metadata: Metadata = { title: "Confirmar acceso" };

/**
 * Landing page of the emailed link. Opening it does NOT use the link (mail scanners open
 * links automatically); only pressing the button does (brief §8.1.2).
 */
export default async function ConfirmPage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token = "" } = await searchParams;
  const usable = token ? await linkIsUsable(getDb(), token, new Date(), ["welcome", "login", "device_change"]) : false;
  if (!usable) {
    return (
      <>
        <h1>Este enlace ya no sirve</h1>
        <p>Puede que ya lo hayas usado o que hayan pasado más de 15 minutos. Pide uno nuevo y entra desde ese correo.</p>
        <Link className={buttons.primary} href="/acceso/entrar">
          Pedir un enlace nuevo
        </Link>
      </>
    );
  }
  return (
    <>
      <span className="eyebrow">Un paso más</span>
      <h1>Entra a tu espacio</h1>
      <p>
        Vas a entrar desde este dispositivo. Si tu cuenta estaba abierta en otro, se desconectará allí y te avisaremos por
        correo.
      </p>
      <form action={confirmAccess} className={styles.form}>
        <input type="hidden" name="token" value={token} />
        <button className={buttons.primary} type="submit">
          Entrar desde este dispositivo
        </button>
      </form>
    </>
  );
}
