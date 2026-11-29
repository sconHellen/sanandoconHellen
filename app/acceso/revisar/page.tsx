import type { Metadata } from "next";

export const metadata: Metadata = { title: "Cambio de dispositivo en revisión" };

export default function ReviewPage() {
  return (
    <>
      <span className="eyebrow">Cambio de dispositivo</span>
      <h1>Lo revisamos contigo</h1>
      <p>
        Tu cuenta cambió de dispositivo varias veces este mes. Para cuidar tu acceso, este cambio queda pendiente hasta que
        lo revisemos personalmente. Mientras tanto, puedes seguir usando tu dispositivo de siempre.
      </p>
      <p>Si necesitas ayuda, responde a cualquiera de nuestros correos y te ayudamos.</p>
    </>
  );
}
