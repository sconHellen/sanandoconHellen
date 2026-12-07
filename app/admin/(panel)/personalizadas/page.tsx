import type { Metadata } from "next";
import Link from "next/link";
import { getDb } from "@/db/client";
import { fmtDate, label, ORDER_STATUS_LABEL } from "@/lib/admin/format";
import { requireAdmin } from "@/lib/admin/session";
import { adminCustomList } from "@/lib/custom-meditation/service";
import { daysLeft } from "@/lib/custom-meditation/validate";
import styles from "../panel.module.css";

export const metadata: Metadata = { title: "Meditaciones personalizadas" };

function stateOf(r: Awaited<ReturnType<typeof adminCustomList>>[number], now: Date) {
  if (r.orderStatus !== "approved") return label(ORDER_STATUS_LABEL, r.orderStatus);
  if (!r.brief) return "Esperando lo que quiere trabajar";
  if (r.brief.deliveredAt) return `Entregada el ${fmtDate(r.brief.deliveredAt, false)}`;
  const d = daysLeft(r.brief.dueAt, now);
  return d < 0 ? `Atrasada ${-d} día(s)` : d === 0 ? "Vence hoy" : `Faltan ${d} día(s)`;
}

export default async function CustomList() {
  await requireAdmin();
  const rows = await adminCustomList(getDb());
  const now = new Date();
  const crisis = rows.filter((r) => r.brief?.crisis && !r.brief.deliveredAt && r.orderStatus === "approved").length;
  return (
    <>
      <h1>Meditaciones personalizadas</h1>
      <p className={styles.muted}>
        Primero las que tienen señales de crisis, luego las que hay que crear (la fecha más cercana arriba), las que esperan lo que
        la persona quiere trabajar y al final las entregadas. Plazo: 8 días desde que la persona lo cuenta.
      </p>
      {crisis ? (
        <p className={styles.alert} role="status">
          {crisis} pedido(s) con señales de crisis. A la persona ya se le mostraron líneas de ayuda; revísalos primero.
        </p>
      ) : null}
      <div className={styles.tableWrap}>
        <table className={styles.table}>
          <thead>
            <tr>
              <th scope="col">Persona</th>
              <th scope="col">Estado</th>
              <th scope="col">Comprada</th>
              <th scope="col">Fecha límite</th>
              <th scope="col">Pedido</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.orderId}>
                <td>
                  <Link href={`/admin/personas/${r.userId}`}>{r.email}</Link>
                  {r.brief?.crisis ? <span className={styles.badge}> Prioridad</span> : null}
                </td>
                <td>{stateOf(r, now)}</td>
                <td>{fmtDate(r.boughtAt, false)}</td>
                <td>{r.brief ? fmtDate(r.brief.dueAt, false) : "—"}</td>
                <td>{r.brief ? <Link href={`/admin/personalizadas/${r.brief.id}`}>{r.brief.deliveredAt ? "Ver" : "Abrir y entregar"}</Link> : "—"}</td>
              </tr>
            ))}
            {rows.length ? null : (
              <tr>
                <td colSpan={5} className={styles.muted}>
                  Todavía no hay pedidos.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </>
  );
}
