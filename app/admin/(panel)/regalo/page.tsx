import type { Metadata } from "next";
import buttons from "@/components/Button.module.css";
import { Pager, pageFrom } from "@/components/admin/Pager";
import { getDb } from "@/db/client";
import { fmtDate } from "@/lib/admin/format";
import { listGifts } from "@/lib/admin/ops";
import { requireAdmin } from "@/lib/admin/session";
import styles from "../panel.module.css";

export const metadata: Metadata = { title: "Regalo" };

export default async function Gifts({ searchParams }: { searchParams: Promise<{ pagina?: string }> }) {
  await requireAdmin();
  const page = pageFrom((await searchParams).pagina);
  const { rows, hasMore } = await listGifts(getDb(), page);
  return (
    <>
      <h1>Correos del regalo</h1>
      <p className={styles.muted}>
        Personas que dejaron su correo para recibir el regalo, con la fecha de su consentimiento y la versión de la política de
        privacidad que aceptaron.
      </p>
      <div>
        <a className={`${buttons.outline} ${buttons.small}`} href="/admin/exportar/regalo">
          Descargar CSV
        </a>
      </div>
      <div className={styles.tableWrap}>
        <table className={styles.table}>
          <thead>
            <tr>
              <th scope="col">Correo</th>
              <th scope="col">Nombre</th>
              <th scope="col">Fecha</th>
              <th scope="col">Política</th>
              <th scope="col">Baja</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((g) => (
              <tr key={g.email}>
                <td>{g.email}</td>
                <td>{g.name ?? "—"}</td>
                <td>{fmtDate(g.createdAt)}</td>
                <td>{g.privacyVersion}</td>
                <td>{g.unsubscribedAt ? fmtDate(g.unsubscribedAt, false) : "—"}</td>
              </tr>
            ))}
            {rows.length ? null : <tr><td colSpan={5} className={styles.muted}>Todavía nadie pidió el regalo.</td></tr>}
          </tbody>
        </table>
      </div>
      <Pager path="/admin/regalo" params={{}} page={page} hasMore={hasMore} />
    </>
  );
}
