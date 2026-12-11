import type { Metadata } from "next";
import Link from "next/link";
import { Pager, pageFrom } from "@/components/admin/Pager";
import { getDb } from "@/db/client";
import { courtesyStatusLabel, fmtDate, label, PLAN_LABEL, SUB_STATUS_LABEL } from "@/lib/admin/format";
import { isCourtesy, listSubscriptions, SUB_STATUSES } from "@/lib/admin/ops";
import { requireAdmin } from "@/lib/admin/session";
import styles from "../panel.module.css";

export const metadata: Metadata = { title: "Suscripciones" };

export default async function Subscriptions({ searchParams }: { searchParams: Promise<{ estado?: string; pagina?: string }> }) {
  await requireAdmin();
  const { estado, pagina } = await searchParams;
  const page = pageFrom(pagina);
  const { rows, hasMore } = await listSubscriptions(getDb(), estado ?? null, page);
  const now = new Date();
  return (
    <>
      <h1>Suscripciones</h1>
      <nav className={styles.chips} aria-label="Filtrar por estado">
        <Link className={styles.chip} href="/admin/suscripciones" aria-current={!estado ? "true" : undefined}>Todas</Link>
        {SUB_STATUSES.map((s) => (
          <Link key={s} className={styles.chip} href={`/admin/suscripciones?estado=${s}`} aria-current={estado === s ? "true" : undefined}>
            {SUB_STATUS_LABEL[s]}
          </Link>
        ))}
      </nav>
      <div className={styles.tableWrap}>
        <table className={styles.table}>
          <thead>
            <tr>
              <th scope="col">Persona</th>
              <th scope="col">Plan</th>
              <th scope="col">Estado</th>
              <th scope="col">Pagado hasta</th>
              <th scope="col">Alta</th>
              <th scope="col">Último cambio</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((s) => (
              <tr key={s.id}>
                <td><Link href={`/admin/personas/${s.userId}`}>{s.email}</Link></td>
                <td>{isCourtesy(s.code) ? "Cortesía" : label(PLAN_LABEL, s.planKey)}</td>
                <td>{isCourtesy(s.code) ? courtesyStatusLabel(s.status, s.periodEnd, s.signedIn, now) : label(SUB_STATUS_LABEL, s.status)}{s.graceUntil && s.status === "past_due" ? ` · gracia hasta ${fmtDate(s.graceUntil, false)}` : ""}</td>
                <td>{fmtDate(s.periodEnd, false)}</td>
                <td>{fmtDate(s.createdAt, false)}</td>
                <td>{fmtDate(s.updatedAt)}</td>
              </tr>
            ))}
            {rows.length ? null : <tr><td colSpan={6} className={styles.muted}>No hay suscripciones.</td></tr>}
          </tbody>
        </table>
      </div>
      <Pager path="/admin/suscripciones" params={{ estado }} page={page} hasMore={hasMore} />
    </>
  );
}
