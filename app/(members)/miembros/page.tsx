import type { Metadata } from "next";
import Link from "next/link";
import buttons from "@/components/Button.module.css";
import { CustomMeditation, type CustomItemView, type PremiumView } from "@/components/custom/CustomMeditation";
import { CheckIcon, PlayIcon } from "@/components/icons";
import { BreathingPlayer } from "@/components/breathing/BreathingPlayer";
import { Plans } from "@/components/landing/Plans";
import { MeditationSpace, type SpaceGroup } from "@/components/members/MeditationSpace";
import { SoundsPlayer } from "@/components/members/SoundsPlayer";
import { CheckoutButton } from "@/components/checkout/CheckoutButton";
import { BuyCustom } from "@/components/members/BuyCustom";
import { CancelPlan } from "@/components/members/CancelPlan";
import { SpacesGrid } from "@/components/landing/NeedsSection";
import { PLAN_DISPLAY, PLANS, formatUsd } from "@/config/plans";
import { BREATHINGS } from "@/content/breathing";
import { GROUP_GLOW, MEDITATION_GROUP_LIST, MEDITATIONS } from "@/content/meditations";
import { PREMIUM_PER_YEAR } from "@/lib/custom-meditation/allowance";
import { fmtDate } from "@/lib/admin/format";
import { requireMember } from "@/lib/auth/session";
import type { Answers } from "@/lib/custom-meditation/form";
import { balanceLine, cannotBuyYet } from "@/lib/custom-meditation/balance";
import { balanceOf, memberCustomOrders, memberPremiumBriefs, premiumCustomState } from "@/lib/custom-meditation/service";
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
    memberCustomOrders(db, member.userId, now),
    memberPremiumBriefs(db, member.userId),
    premiumCustomState(db, member.userId, now),
  ]);
  const briefView = (b: { id: string; callName: string; intention: string; answers: Answers | null; dueAt: Date; deliveredAt: Date | null; crisis: boolean; scene: boolean; video: boolean }) => ({
    id: b.id,
    callName: b.callName,
    intention: b.intention,
    answers: b.answers,
    dueLabel: fmtDate(b.dueAt, false),
    delivered: Boolean(b.deliveredAt),
    crisis: b.crisis,
    scene: b.scene,
    video: b.video,
  });
  const custom: CustomItemView[] = [
    ...premiumBriefs.map((b) => ({ key: b.id, orderId: null, pack: false, meta: `Incluida en Premium · pedida el ${fmtDate(b.briefAt, false)}`, brief: briefView(b) })),
    ...customOrders.map((o) => ({
      key: o.key,
      orderId: o.brief ? null : o.orderId,
      meta: o.pack
        ? o.brief
          ? `Paquete de ${o.pack.size} · pedida el ${fmtDate(o.brief.briefAt, false)}`
          : `Paquete de ${o.pack.size} · te ${o.pack.left === 1 ? "queda 1" : `quedan ${o.pack.left}`} · puedes pedirlas hasta el ${fmtDate(o.pack.expiresAt, false)}`
        : `Compra del ${fmtDate(o.boughtAt, false)}`,
      pack: Boolean(o.pack),
      brief: o.brief ? briefView(o.brief) : null,
    })),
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
  // Bought only a personalised meditation (no plan, decision of 2026-12-10): the page shows just
  // that, plus a small invitation to the plans, instead of the whole catalog behind a lock.
  const customOnly = !hasPlan && !plan && !premium && custom.length > 0;
  // One count for everything bought or included; another one can be bought only once every
  // meditation owned has been asked for (Hellen, 2026-12-11).
  const balance = balanceOf(customOrders, premiumState);
  const balanceText = balanceLine(balance, premiumState?.period ?? null);
  const buyCustomLead = "Una meditación creada para ti, con el sonido real de los cuencos de Hellen. La recibes en un máximo de 8 días.";
  const meditationCount = MEDITATION_GROUP_LIST.reduce((n, g) => n + g.items.filter((id) => MEDITATIONS[id]).length, 0);
  // "Espacio para meditar" (Hellen's design): every meditation inside its space.
  const spaceGroups: SpaceGroup[] = MEDITATION_GROUP_LIST.map((g) => ({
    title: g.title,
    sub: g.sub,
    color: g.color,
    glow: GROUP_GLOW[g.title] ?? "rgba(190,160,255,.3)",
    rows: g.items
      .map((id) => MEDITATIONS[id])
      .filter((x) => x !== undefined)
      .map((x) => ({
        id: x.id,
        title: x.n,
        meta: `${minutesLabel(x.end)} · ${x.p}`,
        accent: x.a,
        href: hasPlan ? `/miembros/meditaciones/${x.id}` : "#mi-plan",
        locked: !hasPlan,
        done: Boolean(progress.get(x.id)?.completed),
      })),
  }));
  const resumeMed = resume && Object.hasOwn(MEDITATIONS, resume.id) ? MEDITATIONS[resume.id] : undefined;

  return (
    <>
      <header className={m.intro}>
        <span className="eyebrow">{member.name ? `Hola, ${member.name}` : "Hola"}</span>
        <h1>Mi espacio</h1>
        <p className="lead">
          {customOnly
            ? "Aquí está tu meditación personalizada: cuéntale a Hellen qué quieres trabajar y escúchala cuando esté lista."
            : "Todas tus meditaciones, respiraciones y sonidos, en un solo lugar. Elige lo que necesitas hoy."}
        </p>
      </header>

      {custom.length || premium ? (
        <section id="personalizada" className={m.section} aria-labelledby="personalizada-titulo">
          <h2 id="personalizada-titulo">Tu meditación personalizada</h2>
          {balanceText ? (
            <p className={m.balance} data-balance>
              {balanceText}
            </p>
          ) : null}
          <CustomMeditation items={custom} premium={premium} defaultName={member.name ?? ""} />
          {premium && balance.canBuy ? (
            <BuyCustom email={member.email} title="¿Quieres otra meditación personalizada?" lead={`Ya pediste las que incluye tu plan. ${buyCustomLead}`} />
          ) : null}
        </section>
      ) : null}

      {customOnly ? (
        <>
          <section className={m.section} aria-labelledby="otra-titulo">
            <h2 id="otra-titulo">¿Quieres otra meditación?</h2>
            {balance.canBuy ? <BuyCustom email={member.email} title="Pide otra cuando la necesites." lead={buyCustomLead} /> : <p>{cannotBuyYet(balance)}</p>}
          </section>
          <section id="mi-plan" className={m.section} aria-labelledby="plan-titulo">
            <h2 id="plan-titulo">¿Quieres acompañarte también el resto de los días?</h2>
            <p>Con un plan tienes todas las meditaciones, las respiraciones guiadas y los sonidos para relajarte, cuando los necesites.</p>
            <div className={m.row}>
              <a className={buttons.gold} href="/#planes">
                Conoce los planes
              </a>
            </div>
            <SpacesGrid locked />
          </section>
        </>
      ) : (
        <>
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
            <MeditationSpace
              groups={spaceGroups}
              breathing={<BreathingPlayer space breathingId="cuadrada" initialAccess={access} plansHref="#mi-plan" />}
            />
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
              <div className={`${m.resume} ${plan.tier === "basic" ? m.planCard : m.planSolo}`}>
                <div>
                  <span className={m.meta}>{plan.courtesy ? "Acceso de cortesía" : plan.period === "yearly" ? "Pago anual" : "Pago mensual"}</span>
                  <h3>Plan {PLAN_DISPLAY[plan.tier].name}</h3>
                  <p className={m.meta}>
                    {plan.until ? `Tienes acceso hasta el ${fmtDate(plan.until, false)}.` : "Se renueva automáticamente. Puedes cancelarlo cuando quieras, aquí mismo o desde tu cuenta de Hotmart, en Mis compras."}
                  </p>
                  <ul className={m.included} aria-label="Lo que tienes disponible" data-plan-includes>
                    <li>
                      <CheckIcon size={16} />
                      <span>
                        <a href="#meditaciones">Todas las meditaciones</a>: {meditationCount} en {MEDITATION_GROUP_LIST.length} espacios
                      </span>
                    </li>
                    <li>
                      <CheckIcon size={16} />
                      <span>
                        <a href="#meditaciones">{BREATHINGS.length} respiraciones conscientes</a>
                      </span>
                    </li>
                    <li>
                      <CheckIcon size={16} />
                      <span>
                        <a href="#sonidos">Sonidos</a> para relajarte, concentrarte o dormir
                      </span>
                    </li>
                    <li>
                      <CheckIcon size={16} />
                      <span>Las nuevas meditaciones que se sumen</span>
                    </li>
                    {plan.tier === "premium" ? (
                      <li className={m.gold}>
                        <CheckIcon size={16} />
                        <span>
                        {balance.left > 0 ? (
                          <>
                            {balance.left === 1 ? "1 meditación personalizada disponible" : `${balance.left} meditaciones personalizadas disponibles`} ·{" "}
                            <a href="#personalizada">{balance.left === 1 ? "Pídela aquí" : "Pídelas aquí"}</a>
                          </>
                        ) : premiumState?.allowance.yearly ? (
                          `Ya pediste tus ${premiumState.allowance.yearly.total} meditaciones personalizadas de este año`
                        ) : (
                          "Ya pediste tu meditación personalizada de este mes"
                        )}
                        </span>
                      </li>
                    ) : null}
                  </ul>
                  {plan.cancellable ? <CancelPlan subscriptionId={plan.subscriptionId} planName={PLAN_DISPLAY[plan.tier].name} periodEnd={plan.periodEnd?.toISOString() ?? null} /> : null}
                </div>
                {plan.tier === "basic" ? (
                  <div>
                    <p>
                      <strong>Pasa a Premium</strong> y recibe además {PREMIUM_PER_YEAR} meditaciones al año diseñadas para tu historia, tus necesidades y tus intenciones, con el sonido real de los cuencos de Hellen.
                    </p>
                    <div className={m.row}>
                      <CheckoutButton item="premium_yearly" className={`${buttons.primary} ${buttons.small}`} label={`Premium anual · ${formatUsd(PLANS.premium_yearly.priceUsd)} USD`} />
                    </div>
                    <p className={m.meta}>Si pasas a Premium, cancela {PLAN_DISPLAY.basic.name} desde tu cuenta de Hotmart, en Mis compras, para no pagar los dos.</p>
                    {balance.canBuy ? (
                      <BuyCustom email={member.email} title="¿O prefieres solo una meditación personalizada?" lead={buyCustomLead} />
                    ) : (
                      <p className={m.meta}>{cannotBuyYet(balance)}</p>
                    )}
                  </div>
                ) : null}
              </div>
            ) : (
              <Plans />
            )}
            <p className={m.meta}>
              ¿Quieres una sesión 1 a 1 con Hellen? <a href="/#uno-a-uno">Mira las sesiones y servicios</a>.
            </p>
          </section>
        </>
      )}
    </>
  );
}
