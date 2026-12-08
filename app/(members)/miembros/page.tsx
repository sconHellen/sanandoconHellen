import type { Metadata } from "next";
import Link from "next/link";
import buttons from "@/components/Button.module.css";
import { CustomMeditation, type CustomItemView, type PremiumView } from "@/components/custom/CustomMeditation";
import { CheckIcon, PlayIcon } from "@/components/icons";
import { Catalog } from "@/components/landing/Catalog";
import { Plans } from "@/components/landing/Plans";
import { SoundsPlayer } from "@/components/members/SoundsPlayer";
import { PLAN_DISPLAY, PLANS, checkoutHref, formatUsd } from "@/config/plans";
import { MEDITATION_GROUP_LIST, MEDITATIONS } from "@/content/meditations";
import { fmtDate } from "@/lib/admin/format";
import { requireMember } from "@/lib/auth/session";
import { memberCustomOrders, memberPremiumBriefs, premiumCustomState } from "@/lib/custom-meditation/service";
import { getViewerAccess } from "@/lib/media/viewer";
import { progressFor, resumeCandidate } from "@/lib/members/catalog";
import { currentPlan } from "@/lib/members/plan";
import { syncedDb } from "@/lib/members/server";
import { CALM_SOUNDS } from "@/lib/members/sounds";
import { minutesLabel, percent, skyOf } from "@/lib/members/view";
import m from "./members.module.css";

export const metadata: Metadata = { title: "Mi espacio" };


/**
 * The personal page (decision of 2026-12-02): everything the plan opens, on one page —
 * meditations, breathing, sounds — and "Mi plan" at the end.
 */
export default async function PersonalPage() {
  const member = await requireMember();
  const db = await syncedDb();
  const now = new Date();
  const hasPlan = member.entitlements.has("catalog");
  const [progress, resume, plan, access, customOrders, premiumBriefs, premiumState] = await Promise.all([
    progressFor(db, member.userId),
    hasPlan ? resumeCandidate(db, member.userId) : Promise.resolve(null),
    currentPlan(db, member.userId, now),
    getViewerAccess(),
    memberCustomOrders(db, member.userId),
    memberPremiumBriefs(db, member.userId),
    premiumCustomState(db, member.userId, now),
  ]);
  const briefView = (b: { id: string; callName: string; intention: string; dueAt: Date; deliveredAt: Date | null; crisis: boolean }) => ({
    id: b.id,
    callName: b.callName,
    intention: b.intention,
    dueLabel: fmtDate(b.dueAt, false),
    delivered: Boolean(b.deliveredAt),
    crisis: b.crisis,
  });
  const custom: CustomItemView[] = [
    ...premiumBriefs.map((b) => ({ key: b.id, orderId: null, meta: `Incluida en Premium · pedida el ${fmtDate(b.briefAt, false)}`, brief: briefView(b) })),
    ...customOrders.map((o) => ({ key: o.orderId, orderId: o.orderId, meta: `Compra del ${fmtDate(o.boughtAt, false)}`, brief: o.brief ? briefView(o.brief) : null })),
  ];
  const premium: PremiumView | null = premiumState
    ? {
        period: premiumState.period,
        canRequest: premiumState.allowance.canRequest,
        waitingPayment: premiumState.waitingPayment,
        nextLabel: fmtDate(premiumState.allowance.nextCycle, false),
        yearly: premiumState.allowance.yearly
          ? { left: premiumState.allowance.yearly.left, total: premiumState.allowance.yearly.total, renewsLabel: fmtDate(premiumState.allowance.yearly.renewsAt, false) }
          : null,
      }
    : null;
  const resumeMed = resume && Object.hasOwn(MEDITATIONS, resume.id) ? MEDITATIONS[resume.id] : undefined;

  return (
    <>
      <header className={m.intro}>
        <span className="eyebrow">{member.name ? `Hola, ${member.name}` : "Hola"}</span>
        <h1>Mi espacio</h1>
        <p className="lead">Todas tus meditaciones, respiraciones y sonidos, en un solo lugar. Elige lo que necesitas hoy.</p>
      </header>

      {custom.length || premium ? (
        <section id="personalizada" className={m.section} aria-labelledby="personalizada-titulo">
          <h2 id="personalizada-titulo">Tu meditación personalizada</h2>
          <CustomMeditation items={custom} premium={premium} defaultName={member.name ?? ""} />
        </section>
      ) : null}

      {resume && resumeMed ? (
        <section className={m.section} aria-labelledby="retomar">
          <h2 id="retomar">Retomar donde lo dejaste</h2>
          <div className={m.resume}>
            <div className={m.art} style={skyOf(resumeMed)} aria-hidden="true" />
            <div>
              <span className={m.meta}>
                {resumeMed.group} · {minutesLabel(resumeMed.end)}
              </span>
              <h3>{resumeMed.n}</h3>
              <div className={m.bar} role="img" aria-label={`Escuchada al ${percent(resume.position, resumeMed.end)} %`}>
                <span style={{ width: `${percent(resume.position, resumeMed.end)}%` }} />
              </div>
            </div>
            <Link className={buttons.primary} href={`/miembros/meditaciones/${resumeMed.id}`}>
              <PlayIcon /> Continuar
            </Link>
          </div>
        </section>
      ) : null}

      <section id="meditaciones" className={m.section} aria-labelledby="meditaciones-titulo">
        <h2 id="meditaciones-titulo">Meditaciones</h2>
        {MEDITATION_GROUP_LIST.map((g) => (
          <div key={g.title} className={m.group}>
            <h3>{g.title}</h3>
            <p className={m.meta}>{g.sub}</p>
            <ul className={m.grid}>
              {g.items
                .map((id) => MEDITATIONS[id])
                .filter((x) => x !== undefined)
                .map((x) => {
                  const p = progress.get(x.id);
                  const pct = p && !p.completed ? percent(p.position, x.end) : 0;
                  return (
                    <li key={x.id}>
                      <Link className={m.card} href={hasPlan ? `/miembros/meditaciones/${x.id}` : "#mi-plan"}>
                        <div className={m.art} style={skyOf(x)} aria-hidden="true" />
                        <div className={m.body}>
                          <span className={m.meta}>{minutesLabel(x.end)}</span>
                          <h4>{x.n}</h4>
                          <p className={m.purpose}>{x.p}</p>
                          {p?.completed ? (
                            <span className={m.done}>
                              <CheckIcon size={16} /> Escuchada
                            </span>
                          ) : pct > 0 ? (
                            <div className={m.bar} role="img" aria-label={`Escuchada al ${pct} %`}>
                              <span style={{ width: `${pct}%` }} />
                            </div>
                          ) : null}
                          <span className={`${buttons.soft} ${buttons.small} ${m.cta}`}>
                            <PlayIcon /> {hasPlan ? (pct > 0 ? "Continuar" : "Escuchar") : "Con tu plan"}
                          </span>
                        </div>
                      </Link>
                    </li>
                  );
                })}
            </ul>
          </div>
        ))}
      </section>

      <section id="respiraciones" className={m.section} aria-labelledby="respiraciones-titulo">
        <h2 id="respiraciones-titulo">Respiraciones</h2>
        <p className="lead">Sigue el círculo: cuando crece, inhala; cuando se queda quieto, sostén; cuando se encoge, exhala despacio.</p>
        <Catalog initialAccess={access} show="breathings" />
      </section>

      <section id="sonidos" className={m.section} aria-labelledby="sonidos-titulo">
        <h2 id="sonidos-titulo">Sonidos</h2>
        <p className="lead">Sin palabras, solo calma. Para relajarte, concentrarte o descansar antes de dormir.</p>
        {member.entitlements.has("sounds") ? (
          <SoundsPlayer sounds={CALM_SOUNDS} />
        ) : (
          <p className={m.notice}>Los sonidos se abren con tu plan.</p>
        )}
      </section>

      <section id="mi-plan" className={m.section} aria-labelledby="plan-titulo">
        <h2 id="plan-titulo">Mi plan</h2>
        {plan ? (
          <div className={m.resume}>
            <div>
              <span className={m.meta}>{plan.courtesy ? "Acceso de cortesía" : plan.period === "yearly" ? "Pago anual" : "Pago mensual"}</span>
              <h3>Plan {PLAN_DISPLAY[plan.tier].name}</h3>
              <p className={m.meta}>
                {plan.until ? `Tienes acceso hasta el ${fmtDate(plan.until, false)}.` : "Se renueva automáticamente. Puedes cancelarlo cuando quieras desde tu cuenta de Hotmart."}
              </p>
            </div>
            {plan.tier === "basic" ? (
              <div>
                <p>
                  <strong>Pasa a Premium</strong> y recibe además meditaciones diseñadas para tu historia, tus necesidades y tus intenciones: una al mes, o 12 en el año con el plan anual.
                </p>
                <div className={m.row}>
                  <a className={`${buttons.primary} ${buttons.small}`} href={checkoutHref(PLANS.premium_monthly, "/#planes")}>
                    Premium mensual · {formatUsd(PLANS.premium_monthly.priceUsd)} USD
                  </a>
                  <a className={`${buttons.outline} ${buttons.small}`} href={checkoutHref(PLANS.premium_yearly, "/#planes")}>
                    Premium anual · {formatUsd(PLANS.premium_yearly.priceUsd)} USD
                  </a>
                </div>
                <p className={m.meta}>Si pasas a Premium, cancela {PLAN_DISPLAY.basic.name} desde tu cuenta de Hotmart para no pagar los dos.</p>
              </div>
            ) : (
              <p>
                <CheckIcon size={16} /> Tu plan incluye meditaciones personalizadas.{" "}
                <a href="#personalizada">Pídela aquí</a>.
              </p>
            )}
          </div>
        ) : (
          <Plans />
        )}
        <p className={m.meta}>
          ¿Quieres una sesión 1 a 1 con Hellen? <a href="/#uno-a-uno">Mira las sesiones y servicios</a>.
        </p>
      </section>
    </>
  );
}
