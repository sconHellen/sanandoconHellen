import type { Metadata } from "next";
import Link from "next/link";
import buttons from "@/components/Button.module.css";
import { ACCESS } from "@/config/access";
import styles from "../acceso.module.css";

export const metadata: Metadata = { title: "Gracias por tu compra" };

/**
 * Where Hotmart sends the buyer right after paying (configured in Hotmart, see docs/HOTMART.md).
 * It does not trust any query parameter: access only ever arrives by email.
 */
export default function ThanksPage() {
  return (
    <>
      <span className="eyebrow">Compra recibida</span>
      <h1>¡Gracias por darte este espacio!</h1>
      <p>
        En unos minutos te llega un correo de <strong>hola@sanandoconhellen.com</strong> con el asunto{" "}
        <strong>«Tu acceso a Sanando con Hellen»</strong>. Ábrelo en el dispositivo donde vas a escuchar tus meditaciones y
        pulsa <strong>«Entrar a mi espacio»</strong>.
      </p>
      <ul className={styles.note}>
        <li>Llega al correo con el que pagaste en Hotmart.</li>
        <li>Si no lo ves, revisa la carpeta de spam o promociones.</li>
        <li>
          El enlace sirve una sola vez y vence en {ACCESS.linkMinutes} minutos. Si venció, pide otro: es inmediato.
        </li>
        <li>También recibirás el recibo de Hotmart; ese correo es solo el comprobante de pago.</li>
      </ul>
      <Link className={buttons.outline} href="/acceso/entrar">
        ¿No te llegó? Pídelo aquí
      </Link>
    </>
  );
}
