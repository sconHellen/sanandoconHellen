import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { TermsForm } from "@/components/access/TermsForm";
import { getMember } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Antes de empezar" };

export default async function TermsPage() {
  const member = await getMember();
  if (!member) redirect("/acceso/entrar");
  if (!member.pendingLegal.length) redirect("/miembros");
  return (
    <>
      <span className="eyebrow">Antes de empezar</span>
      <h1>{member.name ? `Hola, ${member.name}` : "Hola"}</h1>
      <p>
        Para entrar a tu espacio necesitamos que leas y aceptes estos documentos. Si alguno cambia, te lo volveremos a
        pedir.
      </p>
      <TermsForm pending={member.pendingLegal} />
    </>
  );
}
