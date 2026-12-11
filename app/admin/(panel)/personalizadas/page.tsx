import type { Metadata } from "next";
import Link from "next/link";
import { getDb } from "@/db/client";
import { fmtDate, label, ORDER_STATUS_LABEL, SUB_STATUS_LABEL } from "@/lib/admin/format";
import { requireAdmin } from "@/lib/admin/session";
import { openChanges } from "@/lib/custom-meditation/changes";
import { adminCustomList } from "@/lib/custom-meditation/service";
import { daysLeft } from "@/lib/custom-meditation/validate";
import { CUSTOM_MEDITATION } from "@/config/custom-meditation";
import styles from "../panel.module.css";

export const metadata: Metadata = { title: "Meditaciones personalizadas" };

function stateOf(r: Awaited<ReturnType<typeof adminCustomList>>[number], now: Date) {
  if (!r.payOk) return r.source === "order" ? label(ORDER_STATUS_LABEL, r.payStatus) : `Premium ${label(SUB_STATUS_LABEL, r.payStatus).toLowerCase()}`;
  if (!r.brief) return "Esperando lo que quiere trabajar";
  if (r.brief.deliveredAt) return `Entregada el ${fmtDate(r.brief.deliveredAt, false)}`;
  const d = daysLeft(r.brief.dueAt, now);
  return d < 0 ? `Atrasada ${-d} día(s)` : d === 0 ? "Vence hoy" : `Faltan ${d} día(s)`;
}

export default async function CustomList() {
  await requireAdmin();
  const db = getDb();
  const [rows, changes] = await Promise.all([adminCustomList(db), openChanges(db)]);
  const changed = new Set(changes.map((c) => c.customId));
  const now = new Date();
  const crisis = rows.filter((r) => r.brief?.crisis && !r.brief.deliveredAt && r.payOk).length;
  return (
    <>
      <h1>Meditaciones personalizadas</h1>
      <p className={styles.muted}>
        Primero las que tienen señales de crisis, luego las que hay que crear (la fecha más cercana arriba), las que esperan lo que
        la persona quiere trabajar y al final las entregadas. Plazo: {CUSTOM_MEDITATION.dueDays} días desde que la persona lo cuenta.
        «Premium» son las incluidas en la suscripción; «Tienda», las compradas sueltas. «Cambio pedido»: la persona pidió un cambio y espera tu respuesta por correo
        (plazo: {CUSTOM_MEDITATION.changeReplyDays} días).
      </p>
      {changes.length ? (
        <p className={styles.alert} role="status">
          {changes.length} pedido(s) de cambio sin responder: {changes.map((c, i) => (
            <span key={c.id}>
              {i ? ", " : ""}
              <Link href={`/admin/personalizadas/${c.customId}#cambios`}>{c.callName || c.email}</Link>
            </span>
          ))}
          .
        </p>
      ) : null}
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
              <th scope="col">Origen</th>
              <th scope="col">Estado</th>
              <th scope="col">Fecha</th>
              <th scope="col">Fecha límite</th>
              <th scope="col">Pedido</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.key}>
                <td>
                  <Link href={`/admin/personas/${r.userId}`}>{r.email}</Link>
                  {r.brief?.crisis ? <span className={styles.badge}> Prioridad</span> : null}
                  {r.brief && changed.has(r.brief.id) ? <span className={styles.badge}> Cambio pedido</span> : null}
                </td>
                <td>{r.source === "premium" ? "Premium" : "Tienda"}</td>
                <td>{stateOf(r, now)}</td>
                <td>{fmtDate(r.boughtAt, false)}</td>
                <td>{r.brief ? fmtDate(r.brief.dueAt, false) : "—"}</td>
                <td>{r.brief ? <Link href={`/admin/personalizadas/${r.brief.id}`}>{r.brief && changed.has(r.brief.id) ? "Ver el cambio" : r.brief.deliveredAt ? "Ver" : "Abrir y entregar"}</Link> : "—"}</td>
              </tr>
            ))}
            {rows.length ? null : (
              <tr>
                <td colSpan={6} className={styles.muted}>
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
