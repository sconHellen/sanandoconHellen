import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import buttons from "@/components/Button.module.css";
import { ChangeRequest, type ChangeRequestView } from "@/components/custom/ChangeRequest";
import { FormView } from "@/components/custom/FormView";
import { getDb } from "@/db/client";
import { FORM_SOURCE, FORM_STATUS, formsList } from "@/lib/account/forms";
import { fmtDate } from "@/lib/admin/format";
import { requireMember } from "@/lib/auth/session";
import { memberChangeState, replyBy } from "@/lib/custom-meditation/changes";
import { memberCustomOrders, memberPremiumBriefs } from "@/lib/custom-meditation/service";
import a from "../../cuenta/account.module.css";

export const metadata: Metadata = { title: "Tu formulario" };

/**
 * One sent personalised-meditation form on its own page (decision of 2026-12-11), read-only,
 * in the form's own design, with «¿Quieres cambiar algo?» below. Only the owner's own meditations are found here.
 */
export default async function SentFormPage({ params }: { params: Promise<{ id: string }> }) {
  const member = await requireMember();
  const { id } = await params;
  const db = getDb();
  const [orders, premium] = await Promise.all([memberCustomOrders(db, member.userId), memberPremiumBriefs(db, member.userId)]);
  const f = formsList(orders, premium, false).find((r) => r.id === id);
  if (!f || !f.id) notFound();
  const change = await memberChangeState(db, member.userId, f.id, new Date());
  const changeView: ChangeRequestView | null = change
    ? {
        status: change.status,
        untilLabel: change.status === "pending" ? null : change.until ? fmtDate(change.until, false) : null,
        pending: change.status === "pending" ? { message: change.request.message, sentLabel: fmtDate(change.request.sentAt, false), replyLabel: fmtDate(replyBy(change.request.sentAt), false) } : null,
        answered: change.history
          .filter((h) => h.answeredAt)
          .map((h) => ({ id: h.id, message: h.message, sentLabel: fmtDate(h.sentAt, false), answeredLabel: fmtDate(h.answeredAt, false) })),
      }
    : null;
  return (
    <>
      <header className={a.intro}>
        <span className="eyebrow">
          {FORM_SOURCE[f.source]} · {FORM_STATUS[f.status]}
        </span>
        <h1>Meditación para {f.callName}</h1>
        <p className={a.meta}>
          Enviado el {fmtDate(f.sentAt, false)}
          {f.deliveredAt ? ` · entregada el ${fmtDate(f.deliveredAt, false)}` : f.dueAt ? ` · lista a más tardar el ${fmtDate(f.dueAt, false)}` : ""}
        </p>
        <div className={a.jump}>
          {f.status === "ready" ? (
            f.scene ? (
              <Link className={buttons.primary} href={`/miembros/mi-meditacion/${f.id}`}>
                Escuchar tu meditación
              </Link>
            ) : (
              <Link className={buttons.primary} href="/miembros#personalizada">
                Escuchar tu meditación
              </Link>
            )
          ) : null}
          {changeView ? (
            <a className={`${buttons.outline} ${buttons.small}`} href="#cambio">
              Pedir un cambio
            </a>
          ) : null}
          <Link className={`${buttons.outline} ${buttons.small}`} href="/miembros/cuenta#formularios">
            Volver a mis formularios
          </Link>
        </div>
      </header>
      <section className={a.section} aria-label="Tu formulario">
        {f.answers ? (
          <FormView answers={f.answers} />
        ) : (
          <>
            <h2>Lo que le contaste a Hellen</h2>
            <p>{f.intention || "Este formulario ya se borró: se guarda hasta 6 meses después de la entrega."}</p>
          </>
        )}
        <p className={a.meta}>Solo lo ven tú y el equipo de Hellen. Se borra 6 meses después de la entrega.</p>
      </section>
      {changeView ? <ChangeRequest id={f.id} view={changeView} /> : null}
    </>
  );
}
