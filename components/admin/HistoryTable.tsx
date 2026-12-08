import Link from "next/link";
import { ACTION_LABEL, fmtDate, label, PLAN_LABEL } from "@/lib/admin/format";
import type { listAdminHistory } from "@/lib/admin/ops";
import styles from "@/app/admin/(panel)/panel.module.css";

type Row = Awaited<ReturnType<typeof listAdminHistory>>["rows"][number];

/** Short, readable detail of an admin action (the full JSON stays in "Actividad"). */
function detail(r: Row): string {
  const m = (r.metadata ?? {}) as Record<string, unknown>;
  const parts: string[] = [];
  if (typeof m.plan === "string") parts.push(label(PLAN_LABEL, m.plan));
  if (typeof m.tier === "string") parts.push(m.tier === "premium" ? "Premium" : "Bienestar");
  if (typeof m.days === "number") parts.push(`${m.days} días`);
  if (typeof m.note === "string" && m.note) parts.push(`“${m.note}”`);
  return parts.join(" · ");
}

/** What the admins did, who did it and to whom. */
export function HistoryTable({ rows, showPerson = true }: { rows: Row[]; showPerson?: boolean }) {
  return (
    <div className={styles.tableWrap}>
      <table className={styles.table}>
        <thead>
          <tr>
            <th scope="col">Fecha</th>
            <th scope="col">Acción</th>
            {showPerson ? <th scope="col">Persona</th> : null}
            <th scope="col">Hecho por</th>
            <th scope="col">Detalle</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id}>
              <td>{fmtDate(r.createdAt)}</td>
              <td>{label(ACTION_LABEL, r.action).replace(/^Panel: /, "")}</td>
              {showPerson ? (
                <td>{r.subjectEmail ? <Link href={`/admin/personas/${r.subjectId}`}>{r.subjectName ?? r.subjectEmail}</Link> : "—"}</td>
              ) : null}
              <td>{r.actorName ?? r.actorEmail ?? "sistema"}</td>
              <td>{detail(r)}</td>
            </tr>
          ))}
          {rows.length ? null : (
            <tr>
              <td colSpan={showPerson ? 5 : 4} className={styles.muted}>Todavía no hay acciones registradas.</td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
