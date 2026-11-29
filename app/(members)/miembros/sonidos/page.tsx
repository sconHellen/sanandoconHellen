import type { Metadata } from "next";
import { requireMember } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Sonidos" };

export default async function Page() {
  await requireMember();
  return (
    <section className="page-intro">
      <span className="eyebrow">Solo sonidos</span>
      <h1>Sin palabras, solo calma</h1>
      <p className="lead">Paisajes sonoros para dormir, concentrarte o simplemente estar. Ponlos de fondo y deja que hagan su magia.</p>
      <p>[PENDIENTE Fase 5: contenido de «Sonidos»]</p>
    </section>
  );
}
