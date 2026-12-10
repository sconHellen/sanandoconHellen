import type { Metadata } from "next";
import Link from "next/link";
import buttons from "@/components/Button.module.css";
import { getDb } from "@/db/client";
import { OPTIONAL_EMAILS, isOptionalEmail, preferencesByToken } from "@/lib/email/preferences";
import { changeSubscription } from "./actions";
import styles from "./page.module.css";

export const metadata: Metadata = { title: "Tus correos", robots: { index: false } };

/** "Darte de baja" from an optional email: confirm with a button, and undo if it was a mistake. */
export default async function Unsubscribe({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ tipo?: string; hecho?: string }> }) {
  const { token } = await params;
  const { tipo, hecho } = await searchParams;
  const row = process.env.DATABASE_URL ? await preferencesByToken(getDb(), token) : null;
  if (!row || !isOptionalEmail(tipo)) {
    return (
      <div className={`container ${styles.box}`}>
        <h1>Este enlace ya no es válido</h1>
        <p>Si quieres dejar de recibir algún correo, escríbenos a privacidad@sanandoconhellen.com y lo hacemos por ti.</p>
        <Link href="/">Volver al inicio</Link>
      </div>
    );
  }
  const { label, column } = OPTIONAL_EMAILS[tipo];
  const off = Boolean(row[column]);
  return (
    <div className={`container ${styles.box}`}>
      <h1>{off ? "Listo, ya no te escribiremos" : "¿Dejar de recibir estos correos?"}</h1>
      {off ? (
        <p>
          {hecho === "baja" ? "Te diste de baja de " : "Ya no recibes "}
          {label} en <strong>{row.email}</strong>. Los correos de tu cuenta (enlaces de acceso, avisos de seguridad y tus meditaciones) siguen llegando.
        </p>
      ) : (
        <p>
          {hecho === "alta" ? "Volviste a recibir " : "Dejarás de recibir "}
          {label} en <strong>{row.email}</strong>.{hecho === "alta" ? "" : " Los correos de tu cuenta seguirán llegando."}
        </p>
      )}
      <form action={changeSubscription}>
        <input type="hidden" name="token" value={token} />
        <input type="hidden" name="tipo" value={tipo} />
        <input type="hidden" name="accion" value={off ? "alta" : "baja"} />
        <button type="submit" className={off ? buttons.outline : buttons.primary}>
          {off ? "Me di de baja por error, volver a recibirlos" : "Sí, darme de baja"}
        </button>
      </form>
      <Link href="/">Volver al inicio</Link>
    </div>
  );
}
