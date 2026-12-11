import { ACCESS } from "@/config/access";
import type { Metadata } from "next";
import Link from "next/link";
import buttons from "@/components/Button.module.css";

export const metadata: Metadata = { title: "Enlace no válido" };

const REASONS: Record<string, string> = {
  usado: "Este enlace ya se usó. Cada enlace sirve una sola vez.",
  vencido: `Este enlace venció: dura ${ACCESS.memberLinkHours} horas.`,
  limite: "Hubo varios intentos seguidos. Espera unos minutos y vuelve a probar.",
  invalido: "No reconocemos este enlace.",
};

export default async function LinkProblemPage({ searchParams }: { searchParams: Promise<{ motivo?: string }> }) {
  const { motivo = "invalido" } = await searchParams;
  return (
    <>
      <h1>No pudimos abrir tu espacio</h1>
      <p>{REASONS[motivo] ?? REASONS.invalido}</p>
      <Link className={buttons.primary} href="/acceso/entrar">
        Entrar con mi correo
      </Link>
    </>
  );
}
