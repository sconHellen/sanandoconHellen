import { PLANS, SERVICES, checkoutHref, formatUsd, monthlyEquivalent, type Plan } from "@/config/plans";
import { CUSTOM_MEDITATION } from "@/config/custom-meditation";
import { TELEGRAM_CIRCLE_URL } from "@/config/contact";
import { LANDING } from "@/config/landing";
import { PREMIUM_PER_YEAR } from "@/lib/custom-meditation/allowance";
import styles from "./Plans.module.css";

/**
 * Plans and personalised meditations on a night sky (Hellen's second proposal, 2026-12-08).
 * Prices and Hotmart links come from config/plans.ts. A plan without its checkout yet (sandbox)
 * links back to #planes, as before; a one-off product without one shows "Muy pronto".
 */

// The Telegram group perks wait for its link (config/contact.ts, config/landing.ts).
const telegram = LANDING.premiumExtras || Boolean(TELEGRAM_CIRCLE_URL);
const BASE = ["Todas las meditaciones y respiraciones", "Las nuevas que se sumen cada mes", "Escúchalas cuando quieras, 24/7"];
const YEARLY = [...(telegram ? ["Grupo privado de Telegram con novedades", "Tips de bienestar cada quince días"] : []), "Contenido exclusivo para miembros"];

interface Card {
  plan: Plan;
  name: string;
  tag: string;
  per: string;
  note: string;
  /** Items in gold are what makes the plan special. */
  items: { t: string; gold?: boolean }[];
  cta: string;
  best?: boolean;
}

const CARDS: Card[] = [
  { plan: PLANS.basic_monthly, name: "Mensual", tag: "Para empezar y probar", per: "USD / mes", note: "Cancela cuando quieras", items: BASE.map((t) => ({ t })), cta: "Empezar mensual" },
  {
    plan: PLANS.basic_yearly,
    name: "Anual Bienestar",
    tag: "Tu práctica, todo el año",
    per: "USD / año",
    note: `Equivale a ${formatUsd(monthlyEquivalent(PLANS.basic_yearly.priceUsd))} USD al mes`,
    items: [...BASE, ...YEARLY].map((t) => ({ t })),
    cta: "Quiero Bienestar",
  },
  {
    plan: PLANS.premium_yearly,
    name: "Anual Premium",
    tag: "Una experiencia hecha para ti",
    per: "USD / año",
    note: `Equivale a ${formatUsd(monthlyEquivalent(PLANS.premium_yearly.priceUsd))} USD al mes`,
    items: [
      { t: "Todo lo del plan Bienestar" },
      { t: `${PREMIUM_PER_YEAR} meditaciones personalizadas al año`, gold: true },
      { t: "Con sonido real de cuencos tibetanos traídos de Nepal", gold: true },
      ...YEARLY.map((t) => ({ t })),
    ],
    cta: "Quiero el Premium",
    best: true,
  },
];

const STEPS = [
  "Hellen lee lo que compartiste en tu formulario",
  "Escribe y revisa tu meditación",
  "Graba los cuencos y prepara el audio",
  `Te la envía en audio MP3 a tu correo, en un máximo de ${CUSTOM_MEDITATION.dueDays} días`,
];

function Check() {
  return (
    <svg className={styles.check} width="18" height="18" viewBox="0 0 24 24" fill="none" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M5 12l5 5L20 7" />
    </svg>
  );
}

/** Link to Hotmart, or a disabled "Muy pronto" while the checkout does not exist yet. */
function Buy({ href, label, solid }: { href: string; label: string; solid?: boolean }) {
  const cls = `${styles.btn} ${solid ? styles.btnSolid : ""}`;
  return href ? (
    <a className={cls} href={href}>
      {label}
    </a>
  ) : (
    <span className={`${cls} ${styles.soon}`} aria-disabled="true">
      Muy pronto
    </span>
  );
}

/** `intro`: the section's own title (landing). Mi espacio shows the plans under its "Mi plan" heading. */
export function Plans({ intro = false }: { intro?: boolean }) {
  const one = SERVICES.custom_meditation.priceUsd ?? 0;
  const pack = SERVICES.custom_pack.priceUsd ?? 0;
  const saving = one * CUSTOM_MEDITATION.packSize - pack;
  return (
    <div className={styles.sky}>
      <div className={styles.inner}>
        {intro ? (
          <div className={styles.head}>
            <span className={styles.eyebrow}>Planes</span>
            <h2 id="planes-titulo">Elige cómo quieres acompañarte</h2>
            <p>Todas las meditaciones y respiraciones, en tu bolsillo, cuando las necesites.</p>
          </div>
        ) : null}

        <div className={styles.grid}>
          {CARDS.map((c) => (
            <article key={c.name} className={`${styles.card} ${c.best ? styles.best : ""}`}>
              {c.best ? <span className={styles.ribbon}>El más completo</span> : null}
              <div className={styles.names}>
                <h3 className={styles.name}>{c.name}</h3>
                <span>{c.tag}</span>
              </div>
              <p className={styles.price}>
                <span className={styles.amount}>{formatUsd(c.plan.priceUsd)}</span>
                <span>{c.per}</span>
              </p>
              <span className={styles.note}>{c.note}</span>
              <ul className={styles.items}>
                {c.items.map((it) => (
                  <li key={it.t} className={it.gold ? styles.gold : undefined}>
                    <Check />
                    <span>{it.t}</span>
                  </li>
                ))}
              </ul>
              <Buy href={checkoutHref(c.plan, "#planes")} label={c.cta} solid={c.best} />
            </article>
          ))}
        </div>

        <section className={styles.custom} aria-labelledby="solo-tu-meditacion">
          <div className={styles.customHead}>
            <span className={styles.orb} aria-hidden="true">
              <svg width="40" height="40" viewBox="0 0 24 24" fill="none" strokeWidth="1.7" strokeLinecap="round">
                <path d="M4 11h16a8 7 0 0 1-16 0zM9 20h6M12 18v2" />
              </svg>
            </span>
            <div className={styles.customText}>
              <span className={styles.eyebrow}>¿Solo quieres tu meditación?</span>
              <h3 id="solo-tu-meditacion" className={styles.customTitle}>
                Una meditación creada para ti, con cuencos de verdad
              </h3>
              <p>
                No son sonidos genéricos de internet. Hellen, sonoterapeuta, toca y graba para ti sus cuencos tibetanos traídos de Nepal:
                vibraciones que acompañan a tu cuerpo a soltar, descansar y volver a ti.
              </p>
            </div>
          </div>

          <div className={styles.offers}>
            <article className={styles.offer}>
              <h4 className={styles.offerName}>1 meditación personalizada</h4>
              <p className={styles.price}>
                <span className={`${styles.amount} ${styles.amountSm}`}>{formatUsd(one)}</span>
                <span>USD · pago único</span>
              </p>
              <span className={styles.offerLine}>Para un momento especial de tu vida.</span>
              <Buy href={checkoutHref(SERVICES.custom_meditation, "")} label="Quiero mi meditación" />
            </article>
            <article className={`${styles.offer} ${styles.offerBest}`}>
              <div className={styles.offerTop}>
                <h4 className={styles.offerName}>Paquete de {CUSTOM_MEDITATION.packSize} meditaciones</h4>
                {saving > 0 ? <span className={styles.saving}>Ahorras {formatUsd(saving)} USD</span> : null}
              </div>
              <p className={styles.price}>
                <span className={`${styles.amount} ${styles.amountSm}`}>{formatUsd(pack)}</span>
                <span>USD · pago único</span>
              </p>
              <span className={styles.offerLine}>Para acompañar un proceso: pídelas cuando las necesites durante un año.</span>
              <Buy href={checkoutHref(SERVICES.custom_pack, "")} label="Quiero el paquete" solid />
            </article>
          </div>

          <div className={styles.how}>
            <h4 className={styles.howTitle}>Cómo se crea tu meditación</h4>
            <ol className={styles.steps}>
              {STEPS.map((t, i) => (
                <li key={t}>
                  <span className={styles.stepN}>{i + 1}</span>
                  <span>{t}</span>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <p className={styles.footnote}>
          Precios en dólares (USD); Hotmart te cobra en la moneda de tu país. Los planes se renuevan automáticamente y puedes cancelarlos
          cuando quieras. 7 días de garantía.
        </p>
      </div>
    </div>
  );
}
