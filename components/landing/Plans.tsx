import { PLANS, checkoutHref, formatUsd, monthlyEquivalent, type Plan } from "@/config/plans";
import buttons from "@/components/Button.module.css";
import { LANDING } from "@/config/landing";
import styles from "./Plans.module.css";

const FEATURES = {
  basic: [
    "Todas las meditaciones",
    "22 respiraciones guiadas",
    "Una meditación nueva cada semana",
    "Sonidos para dormir y relajarte",
    "A tu ritmo, en tu celular, computadora o TV (un dispositivo a la vez)",
  ],
  premium: [
    "Todo lo del plan Básico",
    "Una meditación creada para ti, con tu nombre",
    "Adaptada a lo que estás viviendo",
    "Anual: desde el inicio · mensual: desde tu tercer mes",
    // Extras pending Hellen's decision (config/landing.ts).
    ...(LANDING.premiumExtras ? ["Comunidad de WhatsApp con tips de bienestar", "15% de descuento en las sesiones 1 a 1"] : []),
  ],
};

// Hotmart checkout for the current environment (config/plans.ts); "#planes" until it exists.
const href = (plan: Plan) => checkoutHref(plan, "#planes");

/** Yearly saving against twelve monthly payments, e.g. Básico: 12 × 7,90 − 49 = 45,80. */
export const yearlySaving = (monthly: Plan, yearly: Plan) => Math.round((monthly.priceUsd * 12 - yearly.priceUsd) * 100) / 100;

/** Transparent billing (PDF, page 6): what you pay, how often, the saving and the monthly price. */
function Price({ plan, monthly, period }: { plan: Plan; monthly: Plan; period: "monthly" | "yearly" }) {
  if (period === "yearly") {
    return (
      <div className={styles.yearly}>
        <p className={styles.price}>
          <span className={styles.amount}>{formatUsd(monthlyEquivalent(plan.priceUsd))}</span>
          <span>USD al mes</span>
        </p>
        <p className={styles.note}>
          {formatUsd(plan.priceUsd)} USD facturados al año · ahorras {formatUsd(yearlySaving(monthly, plan))} USD
        </p>
        <p className={styles.note}>
          <strong>Mensual: {formatUsd(monthly.priceUsd)} USD</strong>
        </p>
      </div>
    );
  }
  return (
    <div className={styles.monthly}>
      <p className={styles.price}>
        <span className={styles.amount}>{formatUsd(plan.priceUsd)}</span>
        <span>USD al mes</span>
      </p>
      <p className={styles.note}>Se cobra cada mes · cancela cuando quieras</p>
    </div>
  );
}

/**
 * Monthly / yearly switch built with native radio buttons and CSS :has() — no JavaScript,
 * keyboard accessible, and the server renders both price sets.
 */
export function Plans() {
  return (
    <div className={styles.plans}>
      <fieldset className={styles.switch}>
        <legend className="visually-hidden">Forma de pago</legend>
        <input type="radio" name="periodo" id="periodo-mensual" value="monthly" />
        <label htmlFor="periodo-mensual">Pago mensual</label>
        <input type="radio" name="periodo" id="periodo-anual" value="yearly" defaultChecked />
        <label htmlFor="periodo-anual">Pago anual</label>
      </fieldset>

      <div className={styles.grid}>
        <article className={styles.card}>
          <h3 className={styles.name}>Básico</h3>
          <Price plan={PLANS.basic_monthly} monthly={PLANS.basic_monthly} period="monthly" />
          <Price plan={PLANS.basic_yearly} monthly={PLANS.basic_monthly} period="yearly" />
          <ul className={styles.features}>
            {FEATURES.basic.map((f) => (
              <li key={f}>{f}</li>
            ))}
          </ul>
          <a className={`${buttons.outline} ${styles.cta} ${styles.monthly}`} href={href(PLANS.basic_monthly)}>
            Quiero el Básico
          </a>
          <a className={`${buttons.outline} ${styles.cta} ${styles.yearly}`} href={href(PLANS.basic_yearly)}>
            Quiero el Básico
          </a>
        </article>

        <article className={`${styles.card} ${styles.featured}`}>
          <div className={styles.head}>
            <h3 className={styles.name}>Premium</h3>
            <span className={styles.badge}>Más completo</span>
          </div>
          <Price plan={PLANS.premium_monthly} monthly={PLANS.premium_monthly} period="monthly" />
          <Price plan={PLANS.premium_yearly} monthly={PLANS.premium_monthly} period="yearly" />
          <ul className={styles.features}>
            {FEATURES.premium.map((f) => (
              <li key={f}>{f}</li>
            ))}
          </ul>
          <a className={`${buttons.primary} ${styles.cta} ${styles.ctaFeatured} ${styles.monthly}`} href={href(PLANS.premium_monthly)}>
            Quiero el Premium
          </a>
          <a className={`${buttons.primary} ${styles.cta} ${styles.ctaFeatured} ${styles.yearly}`} href={href(PLANS.premium_yearly)}>
            Quiero el Premium
          </a>
        </article>
      </div>
      <p className={styles.footnote}>
        Precios en dólares; Hotmart te cobra en la moneda de tu país. El plan se renueva solo al final de cada periodo y puedes
        cancelarlo cuando quieras desde Hotmart: sigues con acceso hasta el final de lo que ya pagaste. 7 días de garantía.
      </p>
    </div>
  );
}
