import type { Metadata } from "next";
import { Pager, pageFrom } from "@/components/admin/Pager";
import { getDb } from "@/db/client";
import { ACTION_LABEL, fmtDate, label } from "@/lib/admin/format";
import { listActivity } from "@/lib/admin/ops";
import { requireAdmin } from "@/lib/admin/session";
import styles from "../panel.module.css";

export const metadata: Metadata = { title: "Actividad" };

export default async function Activity({ searchParams }: { searchParams: Promise<{ pagina?: string }> }) {
  await requireAdmin();
  const page = pageFrom((await searchParams).pagina);
  const { rows, hasMore } = await listActivity(getDb(), page);
  return (
    <>
      <h1>Actividad</h1>
      <p className={styles.muted}>Registro de auditoría: accesos, cambios de dispositivo, aceptaciones, avisos de pago y acciones del panel.</p>
      <div className={styles.tableWrap}>
        <table className={styles.table}>
          <thead>
            <tr>
              <th scope="col">Fecha</th>
              <th scope="col">Qué pasó</th>
              <th scope="col">Quién</th>
              <th scope="col">Detalle</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((a) => (
              <tr key={a.id}>
                <td>{fmtDate(a.createdAt)}</td>
                <td>{label(ACTION_LABEL, a.action)}</td>
                <td>{a.actor ?? "sistema"}</td>
                <td className={styles.pre}>{a.metadata ? JSON.stringify(a.metadata) : ""}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Pager path="/admin/actividad" params={{}} page={page} hasMore={hasMore} />
    </>
  );
}
