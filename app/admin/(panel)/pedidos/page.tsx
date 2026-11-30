import type { Metadata } from "next";
import Link from "next/link";
import { Pager, pageFrom } from "@/components/admin/Pager";
import { getDb } from "@/db/client";
import { fmtDate, label, ORDER_STATUS_LABEL, SERVICE_LABEL } from "@/lib/admin/format";
import { listOrders } from "@/lib/admin/ops";
import { requireAdmin } from "@/lib/admin/session";
import styles from "../panel.module.css";

export const metadata: Metadata = { title: "Pedidos" };

export default async function Orders({ searchParams }: { searchParams: Promise<{ pagina?: string }> }) {
  await requireAdmin();
  const page = pageFrom((await searchParams).pagina);
  const { rows, hasMore } = await listOrders(getDb(), page);
  return (
    <>
      <h1>Pedidos de servicios</h1>
      <p className={styles.muted}>Meditación creada para ti, sesiones 1 a 1 y acompañamiento comprados en Hotmart.</p>
      <div className={styles.tableWrap}>
        <table className={styles.table}>
          <thead>
            <tr>
              <th scope="col">Persona</th>
              <th scope="col">Servicio</th>
              <th scope="col">Estado</th>
              <th scope="col">Fecha</th>
              <th scope="col">Transacción</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((o) => (
              <tr key={o.id}>
                <td><Link href={`/admin/personas/${o.userId}`}>{o.email}</Link></td>
                <td>{label(SERVICE_LABEL, o.serviceKey)}</td>
                <td>{label(ORDER_STATUS_LABEL, o.status)}</td>
                <td>{fmtDate(o.createdAt)}</td>
                <td>{o.transaction}</td>
              </tr>
            ))}
            {rows.length ? null : <tr><td colSpan={5} className={styles.muted}>Todavía no hay pedidos.</td></tr>}
          </tbody>
        </table>
      </div>
      <Pager path="/admin/pedidos" params={{}} page={page} hasMore={hasMore} />
    </>
  );
}
