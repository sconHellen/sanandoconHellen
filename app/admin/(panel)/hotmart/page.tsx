import type { Metadata } from "next";
import Link from "next/link";
import buttons from "@/components/Button.module.css";
import { Pager, pageFrom } from "@/components/admin/Pager";
import { getDb } from "@/db/client";
import { EVENT_STATUS_LABEL, fmtDate, label } from "@/lib/admin/format";
import { EVENT_STATUSES, listEvents, listReviews } from "@/lib/admin/ops";
import { requireAdmin } from "@/lib/admin/session";
import { retryEventAction } from "../../actions";
import styles from "../panel.module.css";

export const metadata: Metadata = { title: "Hotmart" };

export default async function HotmartEvents({ searchParams }: { searchParams: Promise<{ estado?: string; pagina?: string }> }) {
  await requireAdmin();
  const { estado, pagina } = await searchParams;
  const page = pageFrom(pagina);
  const db = getDb();
  const [{ rows, hasMore }, reviews] = await Promise.all([listEvents(db, estado ?? null, page), listReviews(db)]);
  return (
    <>
      <h1>Avisos de Hotmart</h1>
      <p className={styles.muted}>
        Cada compra, renovación, cancelación o reembolso llega como un aviso. Los que fallan se reintentan cada noche; también
        puedes reintentarlos aquí.
      </p>
      <nav className={styles.chips} aria-label="Filtrar por estado">
        <Link className={styles.chip} href="/admin/hotmart" aria-current={!estado ? "true" : undefined}>Todos</Link>
        {EVENT_STATUSES.map((s) => (
          <Link key={s} className={styles.chip} href={`/admin/hotmart?estado=${s}`} aria-current={estado === s ? "true" : undefined}>
            {EVENT_STATUS_LABEL[s]}
          </Link>
        ))}
      </nav>
      <div className={styles.tableWrap}>
        <table className={styles.table}>
          <thead>
            <tr>
              <th scope="col">Recibido</th>
              <th scope="col">Tipo</th>
              <th scope="col">Correo</th>
              <th scope="col">Estado</th>
              <th scope="col">Nota</th>
              <th scope="col"><span className="visually-hidden">Acción</span></th>
            </tr>
          </thead>
          <tbody>
            {rows.map((e) => (
              <tr key={e.id}>
                <td>{fmtDate(e.receivedAt)}</td>
                <td>{e.type}{e.env === "sandbox" ? <> <span className={styles.badge}>prueba</span></> : null}</td>
                <td>{e.email ?? "—"}</td>
                <td>{label(EVENT_STATUS_LABEL, e.status)}{e.attempts > 1 ? ` (${e.attempts} intentos)` : ""}</td>
                <td className={styles.pre}>{e.lastError ?? ""}</td>
                <td>
                  {e.status === "failed" || e.status === "pending" ? (
                    <form action={retryEventAction}>
                      <input type="hidden" name="id" value={e.id} />
                      <button type="submit" className={`${buttons.outline} ${buttons.small}`}>Reintentar</button>
                    </form>
                  ) : null}
                </td>
              </tr>
            ))}
            {rows.length ? null : <tr><td colSpan={6} className={styles.muted}>No hay avisos.</td></tr>}
          </tbody>
        </table>
      </div>
      <Pager path="/admin/hotmart" params={{ estado }} page={page} hasMore={hasMore} />

      <section className={styles.card} id="revisar">
        <h2>Para revisar</h2>
        <p className={styles.muted}>Reclamos y otros casos en los que el acceso no se cambia solo y conviene mirar en Hotmart.</p>
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <tbody>
              {reviews.map((r) => (
                <tr key={r.id}>
                  <td>{fmtDate(r.createdAt)}</td>
                  <td>{r.type ?? "—"}</td>
                  <td>{r.email ?? "—"}</td>
                  <td className={styles.pre}>{String((r.metadata as { reason?: string } | null)?.reason ?? "")}</td>
                </tr>
              ))}
              {reviews.length ? null : <tr><td className={styles.muted}>Nada por revisar.</td></tr>}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
