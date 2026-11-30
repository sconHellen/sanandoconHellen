import type { Metadata } from "next";
import Link from "next/link";
import buttons from "@/components/Button.module.css";
import { CourtesyForm } from "@/components/admin/CourtesyForm";
import { Pager, pageFrom } from "@/components/admin/Pager";
import { getDb } from "@/db/client";
import { fmtDate, label, PLAN_LABEL, SUB_STATUS_LABEL } from "@/lib/admin/format";
import { listPeople } from "@/lib/admin/ops";
import { requireAdmin } from "@/lib/admin/session";
import styles from "../panel.module.css";

export const metadata: Metadata = { title: "Personas" };

export default async function People({ searchParams }: { searchParams: Promise<{ q?: string; pagina?: string; borrado?: string }> }) {
  await requireAdmin();
  const { q = "", pagina, borrado } = await searchParams;
  const page = pageFrom(pagina);
  const { rows, hasMore } = await listPeople(getDb(), q, page);
  return (
    <>
      <h1>Personas</h1>
      {borrado ? (
        <p className={styles.alert} role="status">
          La cuenta se borró.
        </p>
      ) : null}
      <details className={styles.card}>
        <summary>Dar acceso de cortesía (sin pasar por Hotmart)</summary>
        <p className={styles.muted}>
          Para pruebas, colaboraciones o regalos. El acceso termina solo en la fecha elegida y queda registrado en Actividad.
        </p>
        <CourtesyForm />
      </details>
      <form className={styles.toolbar} role="search">
        <label className="visually-hidden" htmlFor="q">
          Buscar por correo o nombre
        </label>
        <input id="q" name="q" type="search" defaultValue={q} placeholder="Buscar por correo o nombre" />
        <button type="submit" className={`${buttons.primary} ${buttons.small}`}>
          Buscar
        </button>
      </form>
      <div className={styles.tableWrap}>
        <table className={styles.table}>
          <thead>
            <tr>
              <th scope="col">Correo</th>
              <th scope="col">Nombre</th>
              <th scope="col">Plan</th>
              <th scope="col">Estado</th>
              <th scope="col">Último acceso</th>
              <th scope="col">Alta</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((p) => (
              <tr key={p.id}>
                <td>
                  <Link href={`/admin/personas/${p.id}`}>{p.email}</Link> {p.isAdmin ? <span className={styles.badge}>admin</span> : null}
                </td>
                <td>{p.name ?? "—"}</td>
                <td>{label(PLAN_LABEL, p.plan)}</td>
                <td>{label(SUB_STATUS_LABEL, p.status)}</td>
                <td>{fmtDate(p.lastSeen)}</td>
                <td>{fmtDate(p.createdAt, false)}</td>
              </tr>
            ))}
            {rows.length ? null : (
              <tr>
                <td colSpan={6} className={styles.muted}>
                  No hay resultados.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <Pager path="/admin/personas" params={{ q: q || undefined }} page={page} hasMore={hasMore} />
    </>
  );
}
