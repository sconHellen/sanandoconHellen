import type { Metadata } from "next";
import { HistoryTable } from "@/components/admin/HistoryTable";
import { Pager, pageFrom } from "@/components/admin/Pager";
import { getDb } from "@/db/client";
import { listAdminHistory } from "@/lib/admin/ops";
import { requireAdmin } from "@/lib/admin/session";
import styles from "../panel.module.css";

export const metadata: Metadata = { title: "Histórico" };

export default async function History({ searchParams }: { searchParams: Promise<{ pagina?: string }> }) {
  await requireAdmin();
  const page = pageFrom((await searchParams).pagina);
  const { rows, hasMore } = await listAdminHistory(getDb(), page);
  return (
    <>
      <h1>Histórico</h1>
      <p className={styles.muted}>Lo que se hizo desde el panel: activar, desactivar, cancelar planes, cortesías, borrados y más.</p>
      <HistoryTable rows={rows} />
      <Pager path="/admin/historico" params={{}} page={page} hasMore={hasMore} />
    </>
  );
}
