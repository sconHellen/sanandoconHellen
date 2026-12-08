import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CustomUpload } from "@/components/admin/CustomUpload";
import { getDb } from "@/db/client";
import { fmtDate, label, ORDER_STATUS_LABEL, SUB_STATUS_LABEL } from "@/lib/admin/format";
import { requireAdmin } from "@/lib/admin/session";
import { customById } from "@/lib/custom-meditation/service";
import { daysLeft } from "@/lib/custom-meditation/validate";
import { answerRows, FORM_SECTIONS, type Answers } from "@/lib/custom-meditation/form";
import { Fragment } from "react";
import styles from "../../panel.module.css";

export const metadata: Metadata = { title: "Meditación personalizada" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function CustomDetail({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const row = await customById(getDb(), id);
  if (!row) notFound();
  const b = row.brief;
  const left = daysLeft(b.dueAt, new Date());
  const payLabel = row.source === "premium" ? label(SUB_STATUS_LABEL, row.payStatus) : label(ORDER_STATUS_LABEL, row.payStatus);
  return (
    <>
      <p>
        <Link href="/admin/personalizadas">← Todas las personalizadas</Link>
      </p>
      <h1>Meditación para {b.callName}</h1>
      {b.crisis ? (
        <p className={styles.alert} role="status">
          Prioridad: el texto contiene palabras de crisis. A la persona ya se le mostraron líneas de ayuda. Considera escribirle
          directamente.
        </p>
      ) : null}
      <dl className={styles.dl}>
        <dt>Persona</dt>
        <dd>
          <Link href={`/admin/personas/${b.userId}`}>{row.email}</Link>
          {row.name ? ` · ${row.name}` : ""}
        </dd>
        <dt>Nombre en la meditación</dt>
        <dd>{b.callName}</dd>
        <dt>Lo contó el</dt>
        <dd>{fmtDate(b.briefAt)}</dd>
        <dt>Fecha límite</dt>
        <dd>
          {fmtDate(b.dueAt, false)}
          {b.deliveredAt ? "" : left < 0 ? ` (atrasada ${-left} día(s))` : ` (faltan ${left} día(s))`}
        </dd>
        <dt>Origen</dt>
        <dd>{row.source === "premium" ? `Incluida en Premium (mes desde el ${b.cycleStart ? fmtDate(b.cycleStart, false) : "—"})` : "Compra en la tienda"}</dd>
        <dt>{row.source === "premium" ? "Suscripción" : "Pago"}</dt>
        <dd>{payLabel}</dd>
      </dl>
      {b.answers ? (
        <>
          <h2>Sus respuestas</h2>
          {FORM_SECTIONS.map((s) => {
            const rows = answerRows(b.answers as Answers).filter((r) => r.section === s.title);
            return rows.length ? (
              <section key={s.n} className={styles.card}>
                <h3>
                  {s.n}. {s.title}
                </h3>
                <dl className={styles.dl}>
                  {rows.map((r) => (
                    <Fragment key={r.label}>
                      <dt>{r.label}</dt>
                      <dd className={styles.pre}>{r.value}</dd>
                    </Fragment>
                  ))}
                </dl>
              </section>
            ) : null;
          })}
        </>
      ) : (
        <>
          <h2>Lo que quiere trabajar</h2>
          <p className={styles.pre}>{b.intention}</p>
        </>
      )}

      <h2>{b.deliveredAt ? `Entregada el ${fmtDate(b.deliveredAt)}` : "Entregar"}</h2>
      {b.deliveredAt ? (
        <audio controls preload="none" src={`/api/media/personalizada/${b.id}`} style={{ width: "100%" }}>
          Tu navegador no puede reproducir este audio.
        </audio>
      ) : null}
      {row.payOk ? (
        <CustomUpload id={b.id} replacing={Boolean(b.deliveredAt)} />
      ) : (
        <p className={styles.muted}>El pago ya no está aprobado ({payLabel}); no se puede entregar.</p>
      )}
    </>
  );
}
