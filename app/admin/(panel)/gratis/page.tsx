import type { Metadata } from "next";
import { FreeAccessForm } from "@/components/admin/FreeAccessForm";
import { MEDITATIONS, MEDITATION_GROUP_LIST, minutesOf } from "@/content/meditations";
import { SPACES } from "@/content/spaces";
import { requireAdmin } from "@/lib/admin/session";
import { freeAccess } from "@/lib/catalog/server";
import styles from "../panel.module.css";

export const metadata: Metadata = { title: "Meditaciones gratis" };

export default async function FreePage() {
  await requireAdmin();
  const { free, trial } = await freeAccess();
  // Every meditation belongs to a space: the page lists them space by space, as the site shows them.
  const spaces = SPACES.map((s) => ({
    slug: s.slug,
    need: s.need,
    meditations: (MEDITATION_GROUP_LIST.find((g) => g.title === s.group)?.items ?? [])
      .map((id) => MEDITATIONS[id])
      .filter((m) => m !== undefined)
      .map((m) => ({ id: m.id, title: m.n, minutes: minutesOf(m) })),
  }));
  return (
    <>
      <h1>Meditaciones gratis</h1>
      <p className={styles.muted}>
        Marca <strong>Gratis</strong> en las meditaciones que cualquiera puede escuchar sin registro ni tarjeta, con su música. Las demás
        quedan con candado hasta tener un plan. <strong>En la portada</strong> elige cuál suena en «Escucha la voz de Hellen» de la página
        principal; tiene que ser una de las gratis. Siempre queda al menos una gratis. Una meditación nueva aparece aquí, en su espacio,
        con candado hasta que la marques. Los cambios se ven en la página al guardar.
      </p>
      <FreeAccessForm spaces={spaces} free={free} trial={trial} />
    </>
  );
}
