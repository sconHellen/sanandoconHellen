import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CustomUpload } from "@/components/admin/CustomUpload";
import buttons from "@/components/Button.module.css";
import { getDb } from "@/db/client";
import { customAccessState, customOriginLabel, fmtDate } from "@/lib/admin/format";
import { requireAdmin } from "@/lib/admin/session";
import { changesOf, replyBy } from "@/lib/custom-meditation/changes";
import { customById, personCustomSummary } from "@/lib/custom-meditation/service";
import { answerChangeAction } from "../../../actions";
import { daysLeft, isVideoKey } from "@/lib/custom-meditation/validate";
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
  const db = getDb();
  const [row, changes] = await Promise.all([customById(db, id), changesOf(db, id)]);
  if (!row) notFound();
  const b = row.brief;
  const pkg = b.player as PackagePlayer | null;
  const now = new Date();
  const left = daysLeft(b.dueAt, now);
  const person = await personCustomSummary(db, b.userId, now);
  const others = person.briefs.filter((o) => o.id !== b.id);
  const thisArchived = person.briefs.find((o) => o.id === b.id)?.archived ?? false;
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
        <dd data-origin>{customOriginLabel(row.access)}</dd>
        <dt>{row.source === "premium" ? "Estado del plan" : "Pago"}</dt>
        <dd data-access-state>{customAccessState(row.access, now)}</dd>
        {thisArchived ? (
          <>
            <dt>Archivo</dt>
            <dd>Archivada: la persona ya pidió una meditación más nueva.</dd>
          </>
        ) : null}
      </dl>

      <section aria-labelledby="persona-titulo" className={styles.card}>
        <h2 id="persona-titulo">Meditaciones de esta persona</h2>
        <div className={styles.stats}>
          <div className={styles.stat} data-person-count="delivered">
            <strong>{person.delivered}</strong>
            <span>entregadas</span>
          </div>
          <div className={styles.stat} data-person-count="to-create">
            <strong>{person.toCreate}</strong>
            <span>por crear</span>
          </div>
          <div className={styles.stat} data-person-count="to-ask">
            <strong>{person.toAsk}</strong>
            <span>le quedan por pedir</span>
          </div>
        </div>
        {others.length ? (
          <ul className={styles.muted}>
            {others.map((o) => (
              <li key={o.id}>
                <Link href={`/admin/personalizadas/${o.id}`}>Para {o.callName}</Link> · pedida el {fmtDate(o.briefAt, false)} ·{" "}
                {o.deliveredAt ? `entregada el ${fmtDate(o.deliveredAt, false)}` : `por crear (límite ${fmtDate(o.dueAt, false)})`}
                {o.archived ? " · archivada" : ""}
              </li>
            ))}
          </ul>
        ) : null}
      </section>
      {changes.length ? (
        <section id="cambios" aria-labelledby="cambios-titulo">
          <h2 id="cambios-titulo">Pedidos de cambio</h2>
          <p className={styles.muted}>
            Le llegó a tu correo: respóndele desde ahí (la respuesta va directo a la persona). Después márcalo como respondido; así puede enviar
            otro si lo necesita.
          </p>
          <ul style={{ listStyle: "none", padding: 0, display: "grid", gap: 12 }}>
            {changes.map((c) => (
              <li key={c.id} className={styles.card}>
                <p className={styles.muted}>
                  {fmtDate(c.createdAt)} · {c.afterDelivery ? "después de la entrega" : "antes de la entrega"}
                  {c.answeredAt ? ` · respondido el ${fmtDate(c.answeredAt)}` : ` · responder a más tardar el ${fmtDate(replyBy(c.createdAt), false)}`}
                  {c.crisis ? <span className={styles.badge}> Prioridad</span> : null}
                </p>
                <p className={styles.pre}>{c.message}</p>
                {c.answeredAt ? null : (
                  <form action={answerChangeAction}>
                    <input type="hidden" name="id" value={c.id} />
                    <button type="submit" className={`${buttons.primary} ${buttons.small}`}>
                      Marcar como respondido
                    </button>
                  </form>
                )}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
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
      {b.deliveredAt && !pkg && isVideoKey(b.mediaKey) ? (
        <video controls preload="metadata" playsInline src={`/api/media/personalizada/${b.id}`} style={{ width: "100%", aspectRatio: "16 / 9", borderRadius: 14, background: "#000" }}>
          Tu navegador no puede reproducir este video.
        </video>
      ) : b.deliveredAt ? (
        <audio controls preload="none" src={`/api/media/personalizada/${b.id}`} style={{ width: "100%" }}>
          Tu navegador no puede reproducir este audio.
        </audio>
      ) : null}
      {row.payOk ? (
        <CustomUpload id={b.id} replacing={Boolean(b.deliveredAt)} />
      ) : (
        <p className={styles.muted}>El pago ya no está aprobado ({customAccessState(row.access, now)}); no se puede entregar.</p>
      )}
    </>
  );
}
