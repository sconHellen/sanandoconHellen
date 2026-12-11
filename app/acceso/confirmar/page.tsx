import type { Metadata } from "next";
import Link from "next/link";
import buttons from "@/components/Button.module.css";
import { getDb } from "@/db/client";
import { linkIsUsable } from "@/lib/auth/service";
import { AutoEnter } from "@/components/access/AutoEnter";
import { ACCESS } from "@/config/access";

export const metadata: Metadata = { title: "Confirmar acceso" };

/** Landing page of the emailed link: enters at once (see AutoEnter). */
export default async function ConfirmPage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token = "" } = await searchParams;
  const usable = token ? await linkIsUsable(getDb(), token, new Date(), ["welcome", "login", "device_change"]) : false;
  if (!usable) {
    return (
      <>
        <h1>Este enlace ya no sirve</h1>
        <p>Puede que ya lo hayas usado o que hayan pasado más de {ACCESS.memberLinkHours} horas. No pasa nada: entra con tu correo y te enviamos un código.</p>
        <Link className={buttons.primary} href="/acceso/entrar">
          Entrar con mi correo
        </Link>
      </>
    );
  }
  return (
    <>
      <h1>Entrando a tu espacio…</h1>
      <p>Un momento. Si no entra sola, pulsa el botón.</p>
      <AutoEnter token={token} />
    </>
  );
}
