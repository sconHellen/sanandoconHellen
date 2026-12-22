import type { Metadata } from "next";
import Link from "next/link";
import { getDb } from "@/db/client";
import { customAccessState, customOriginLabel, fmtDate } from "@/lib/admin/format";
import { requireAdmin } from "@/lib/admin/session";
import { openChanges } from "@/lib/custom-meditation/changes";
import { adminCustomList, archivedIds } from "@/lib/custom-meditation/service";
import { daysLeft } from "@/lib/custom-meditation/validate";
import { CUSTOM_MEDITATION } from "@/config/custom-meditation";
import styles from "../panel.module.css";

export const metadata: Metadata = { title: "Meditaciones personalizadas" };

function stateOf(r: Awaited<ReturnType<typeof adminCustomList>>[number], now: Date) {
  if (!r.payOk) return customAccessState(r.access, now);
  if (!r.brief) return "Esperando lo que quiere trabajar";
  if (r.brief.deliveredAt) return `Entregada el ${fmtDate(r.brief.deliveredAt, false)}`;
  const d = daysLeft(r.brief.dueAt, now);
  return d < 0 ? `Atrasada ${-d} día(s)` : d === 0 ? "Vence hoy" : `Faltan ${d} día(s)`;
}

export default async function CustomList({ searchParams }: { searchParams: Promise<{ vista?: string }> }) {
  await requireAdmin();
  const { vista } = await searchParams;
  const showArchived = vista === "archivadas";
  const db = getDb();
  const [all, changes] = await Promise.all([adminCustomList(db), openChanges(db)]);
  const changed = new Set(changes.map((c) => c.customId));
  const now = new Date();
  const archived = archivedIds(all.flatMap((r) => (r.brief ? [r.brief] : [])));
  const isArchived = (r: (typeof all)[number]) => Boolean(r.brief && archived.has(r.brief.id));
  const rows = all.filter((r) => isArchived(r) === showArchived);
  const crisis = all.filter((r) => r.brief?.crisis && !r.brief.deliveredAt && r.payOk).length;
  const count = {
    toCreate: all.filter((r) => r.payOk && r.brief && !r.brief.deliveredAt).length,
    waiting: all.filter((r) => r.payOk && !r.brief).length,
    delivered: all.filter((r) => r.brief?.deliveredAt).length,
    archived: archived.size,
  };
  return (
    <>
      <h1>Meditaciones personalizadas</h1>
      <p className={styles.muted}>
        Primero las que tienen señales de crisis, luego las que hay que crear (la fecha más cercana arriba), las que esperan lo que
        la persona quiere trabajar y al final las entregadas. Plazo: {CUSTOM_MEDITATION.dueDays} días desde que la persona lo cuenta.
        «Cortesía» y «Plan comprado» son las incluidas en un plan Premium (regalado desde el panel o pagado en Hotmart); «Tienda», las compradas
        sueltas. Cuando una persona pide una nueva, su meditación anterior ya entregada pasa a «Archivadas». «Cambio pedido»: la persona pidió un cambio y espera tu respuesta por correo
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
      <section className={styles.stats} aria-label="Cifras de personalizadas">
        <div className={styles.stat} data-count="to-create">
          <strong>{count.toCreate}</strong>
          <span>por crear</span>
        </div>
        <div className={styles.stat} data-count="waiting">
          <strong>{count.waiting}</strong>
          <span>compradas, esperando su formulario</span>
        </div>
        <div className={styles.stat} data-count="delivered">
          <strong>{count.delivered}</strong>
          <span>entregadas (incluye archivadas)</span>
        </div>
      </section>
      <nav className={styles.chips} aria-label="Vista">
        <Link className={styles.chip} href="/admin/personalizadas" aria-current={showArchived ? undefined : "true"}>
          Activas
        </Link>
        <Link className={styles.chip} href="/admin/personalizadas?vista=archivadas" aria-current={showArchived ? "true" : undefined}>
          Archivadas ({count.archived})
        </Link>
      </nav>
      {showArchived ? (
        <p className={styles.muted}>
          Meditaciones ya entregadas de personas que después pidieron otra. Siguen disponibles para la persona en <em>Mi espacio</em>; aquí solo
          salen de la lista principal.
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
                <td title={customOriginLabel(r.access)}>{r.source === "order" ? "Tienda" : r.access.courtesy ? "Cortesía" : "Plan comprado"}</td>
                <td>{stateOf(r, now)}</td>
                <td>{fmtDate(r.boughtAt, false)}</td>
                <td>{r.brief ? fmtDate(r.brief.dueAt, false) : "—"}</td>
                <td>{r.brief ? <Link href={`/admin/personalizadas/${r.brief.id}`}>{r.brief && changed.has(r.brief.id) ? "Ver el cambio" : r.brief.deliveredAt ? "Ver" : "Abrir y entregar"}</Link> : "—"}</td>
              </tr>
            ))}
            {rows.length ? null : (
              <tr>
                <td colSpan={6} className={styles.muted}>
                  {showArchived ? "No hay meditaciones archivadas." : "Todavía no hay pedidos."}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </>
  );
}
