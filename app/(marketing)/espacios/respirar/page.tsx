import type { Metadata } from "next";
import { BreathingPlayer } from "@/components/breathing/BreathingPlayer";
import { NightArea } from "@/components/members/NightArea";
import { getViewerAccess } from "@/lib/media/viewer";

export const metadata: Metadata = {
  title: "Espacio para respirar · Respiraciones guiadas",
  description: "22 respiraciones guiadas por Hellen. La respiración cuadrada es gratuita, sin registro.",
  alternates: { canonical: "/espacios/respirar" },
};

/** Same "Espacio para respirar" as Mi espacio (Hellen's design): the square breathing is free. */
export default async function BreathingSpace() {
  const access = await getViewerAccess();
  return (
    <NightArea>
      <BreathingPlayer space titleAs="h1" breathingId="cuadrada" initialAccess={access} plansHref="/#planes" />
    </NightArea>
  );
}
