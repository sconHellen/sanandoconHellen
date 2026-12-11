import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CustomUpload } from "@/components/admin/CustomUpload";
import { getDb } from "@/db/client";
import { fmtDate, label, ORDER_STATUS_LABEL, SUB_STATUS_LABEL } from "@/lib/admin/format";
import { requireAdmin } from "@/lib/admin/session";
import { customById } from "@/lib/custom-meditation/service";
import { daysLeft } from "@/lib/custom-meditation/validate";
import type { Answers } from "@/lib/custom-meditation/form";
import type { PackagePlayer } from "@/lib/custom-meditation/package";
import { FormView } from "@/components/custom/FormView";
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
  const pkg = b.player as PackagePlayer | null;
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
          <h2>Su formulario</h2>
          <FormView night answers={b.answers as Answers} note={`Enviado el ${fmtDate(b.briefAt)} · solo lectura`} />
        </>
      ) : (
        <>
          <h2>Lo que quiere trabajar</h2>
          <p className={styles.pre}>{b.intention}</p>
        </>
      )}

      <h2>{b.deliveredAt ? `Entregada el ${fmtDate(b.deliveredAt)}` : "Entregar"}</h2>
      {b.deliveredAt && pkg ? (
        <div className={styles.card}>
          <p>
            <strong>Entregada con su escena</strong> (paquete .zip): «{pkg.title || b.callName}» · {Math.max(1, Math.round(pkg.end / 60))} min · {pkg.ch.length}{" "}
            capítulos · {pkg.music ? "con su música" : "sin música propia"}. La persona la ve en <em>Mi espacio</em> con el mismo reproductor de las
            meditaciones.
          </p>
          <iframe
            src={`/api/escenas/personalizada/${b.id}`}
            title="Vista previa de la escena"
            sandbox="allow-scripts"
            style={{ width: "100%", aspectRatio: "16 / 9", border: 0, borderRadius: 14, background: "#000" }}
          />
        </div>
      ) : null}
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
