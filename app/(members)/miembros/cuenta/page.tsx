import type { Metadata } from "next";
import Link from "next/link";
import { CancelPlan } from "@/components/members/CancelPlan";
import { EmailChange } from "@/components/members/EmailChange";
import { PlanHelp } from "@/components/members/PlanHelp";
import { PLAN_DISPLAY } from "@/config/plans";
import { getDb } from "@/db/client";
import * as schema from "@/db/schema";
import { pendingEmailChange } from "@/lib/account/email-change";
import { FORM_SOURCE, FORM_STATUS, formsList } from "@/lib/account/forms";
import { securityOverview } from "@/lib/account/security";
import { fmtDate } from "@/lib/admin/format";
import { requireMember } from "@/lib/auth/session";
import { hasCustomOrder, memberCustomOrders, memberPremiumBriefs, premiumCustomState } from "@/lib/custom-meditation/service";
import { currentPlan } from "@/lib/members/plan";
import { eq } from "drizzle-orm";
import a from "./account.module.css";

export const metadata: Metadata = { title: "Mi cuenta" };

/**
 * "Mi cuenta" (decision of 2026-12-11), opened from the person button beside «Salir»:
 * personal data (with the email change), membership (only with a plan), every personalised
 * meditation's form (only if there are any) and the account's security history.
 */
export default async function AccountPage() {
  const member = await requireMember();
  const db = getDb();
  const now = new Date();
  const [[user], plan, orders, premiumBriefs, premiumState, security, pendingEmail, custom] = await Promise.all([
    db.select({ createdAt: schema.users.createdAt }).from(schema.users).where(eq(schema.users.id, member.userId)).limit(1),
    currentPlan(db, member.userId, now),
    memberCustomOrders(db, member.userId, now),
    memberPremiumBriefs(db, member.userId),
    premiumCustomState(db, member.userId, now),
    securityOverview(db, member.userId, member.deviceId),
    pendingEmailChange(db, member.userId, now),
    hasCustomOrder(db, member.userId),
  ]);
  const hasPlan = member.entitlements.has("catalog");
  const forms = formsList(orders, premiumBriefs, Boolean(premiumState && !premiumState.waitingPayment && premiumState.allowance.canRequest));
  const showForms = forms.length > 0 || custom || Boolean(premiumState);

  return (
    <>
      <header className={a.intro}>
        <span className="eyebrow">Mi cuenta</span>
        <h1>{member.name ? `${member.name}, esta es tu cuenta` : "Tu cuenta"}</h1>
        <nav aria-label="Secciones de mi cuenta" className={a.jump}>
          <a href="#datos">Mis datos</a>
          {hasPlan ? <a href="#membresia">Mi membresía</a> : null}
          {showForms ? <a href="#formularios">Mis formularios</a> : null}
          <a href="#seguridad">Seguridad</a>
        </nav>
      </header>

      <section id="datos" className={a.section} aria-labelledby="datos-titulo">
        <h2 id="datos-titulo">Mis datos</h2>
        <dl className={a.facts}>
          <div>
            <dt>Nombre</dt>
            <dd>{member.name ?? "—"}</dd>
          </div>
          <div>
            <dt>Correo</dt>
            <dd data-account-email>{member.email}</dd>
          </div>
          <div>
            <dt>Miembro desde</dt>
            <dd>{fmtDate(user?.createdAt, false)}</dd>
          </div>
        </dl>
        <EmailChange pendingEmail={pendingEmail} />
      </section>

      {hasPlan ? (
        <section id="membresia" className={a.section} aria-labelledby="membresia-titulo">
          <h2 id="membresia-titulo">Mi membresía</h2>
          {plan ? (
            <div className={a.card}>
              <span className={a.meta}>{plan.courtesy ? "Acceso de cortesía" : plan.period === "yearly" ? "Pago anual" : "Pago mensual"}</span>
              <h3>Plan {PLAN_DISPLAY[plan.tier].name}</h3>
              <p className={a.meta}>
                {plan.until
                  ? `Tienes acceso hasta el ${fmtDate(plan.until, false)}.`
                  : plan.periodEnd
                    ? `Se renueva automáticamente el ${fmtDate(plan.periodEnd, false)}.`
                    : "Se renueva automáticamente con Hotmart."}
              </p>
              {plan.cancellable ? (
                <div className={a.actions}>
                  <CancelPlan subscriptionId={plan.subscriptionId} planName={PLAN_DISPLAY[plan.tier].name} periodEnd={plan.periodEnd?.toISOString() ?? null} />
                  <PlanHelp />
                </div>
              ) : plan.courtesy ? (
                <p className={a.meta}>Hellen te regaló este acceso: no se cobra ni se renueva.</p>
              ) : (
                <p className={a.meta}>
                  Tu plan ya no se renueva. Cuando quieras volver, elige un plan en <Link href="/#planes">Planes</Link>.
                </p>
              )}
            </div>
          ) : (
            <p className={a.meta}>Tu acceso está activo.</p>
          )}
        </section>
      ) : null}

      {showForms ? (
        <section id="formularios" className={a.section} aria-labelledby="formularios-titulo">
          <h2 id="formularios-titulo">Mis formularios</h2>
          <p className={a.meta}>Cada meditación personalizada tiene su formulario. Ábrelo para completarlo o para ver lo que le contaste a Hellen.</p>
          {forms.length ? (
            <ul className={a.list} data-forms>
              {forms.map((f) => (
                <li key={f.key}>
                  <Link href={f.href} className={a.form}>
                    <span className={a.formTitle}>{f.callName ? `Meditación para ${f.callName}` : "Formulario por completar"}</span>
                    <span className={a.meta}>
                      {FORM_SOURCE[f.source]}
                      {f.sentAt ? ` · enviado el ${fmtDate(f.sentAt, false)}` : ""}
                    </span>
                    <span className={`${a.status} ${a[f.status]}`}>{FORM_STATUS[f.status]}</span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p>Todavía no tienes formularios.</p>
          )}
        </section>
      ) : null}

      <section id="seguridad" className={a.section} aria-labelledby="seguridad-titulo">
        <h2 id="seguridad-titulo">Seguridad de mi cuenta</h2>
        <h3>Dispositivos conectados</h3>
        <ul className={a.list}>
          {security.devices.map((d) => (
            <li key={d.id} className={a.row}>
              <span>
                <b>{d.label}</b>
                {d.current ? <span className={a.badge}>Este dispositivo</span> : null}
              </span>
              <span className={a.meta}>
                Desde el {fmtDate(d.since, false)}
                {d.lastSeen ? ` · última vez ${fmtDate(d.lastSeen)}` : ""}
              </span>
            </li>
          ))}
        </ul>
        <h3>Actividad reciente</h3>
        {security.activity.length ? (
          <ol className={a.list} data-activity>
            {security.activity.map((e) => (
              <li key={e.id} className={a.row}>
                <span>
                  {e.what}
                  {e.detail ? <span className={a.meta}> · {e.detail}</span> : null}
                </span>
                <time className={a.meta} dateTime={e.at.toISOString()}>
                  {fmtDate(e.at)}
                </time>
              </li>
            ))}
          </ol>
        ) : (
          <p className={a.meta}>Sin actividad todavía.</p>
        )}
        <p className={a.meta}>
          ¿Ves algo que no reconoces? Sal de tu cuenta y escríbenos a <a href="mailto:privacidad@sanandoconhellen.com">privacidad@sanandoconhellen.com</a>.
        </p>
      </section>
    </>
  );
}
