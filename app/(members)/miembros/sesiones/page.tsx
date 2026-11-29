import type { Metadata } from "next";
import { requireMember } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Sesiones 1 a 1" };

export default async function Page() {
  await requireMember();
  return (
    <section className="page-intro">
      <span className="eyebrow">Sesiones uno a uno</span>
      <h1>Un acompañamiento hecho para ti</h1>
      <p className="lead">Sesiones privadas por videollamada, desde la comodidad de tu casa. Trabajamos juntas lo que hoy te pesa, con prácticas diseñadas para tu momento.</p>
      <p>[PENDIENTE Fase 5: contenido de «Sesiones 1 a 1»]</p>
    </section>
  );
}
