import type { Metadata } from "next";
import { RevokeForm } from "@/components/access/RevokeForm";

export const metadata: Metadata = { title: "No fui yo" };

export default async function NotMePage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token = "" } = await searchParams;
  return (
    <>
      <span className="eyebrow">Seguridad de tu cuenta</span>
      <h1>¿No fuiste tú?</h1>
      <p>Desconecta el dispositivo que entró a tu cuenta. Después podrás volver a entrar desde el tuyo con un enlace nuevo.</p>
      <RevokeForm token={token} />
    </>
  );
}
