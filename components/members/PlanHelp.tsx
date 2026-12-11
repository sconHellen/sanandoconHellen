import styles from "./PlanHelp.module.css";

const HOTMART_PURCHASES = "https://consumer.hotmart.com";

/**
 * "Pausar" and "Cambiar de plan" (decision of 2026-12-11). Hotmart's API (checked on
 * developers.hotmart.com, 2026-12-11) can cancel, reactivate and move the charge day of a
 * subscription, but has no pause and no plan change, so both explain what to do instead.
 */
export function PlanHelp() {
  return (
    <div className={styles.help}>
      <details>
        <summary>Pausar mi plan</summary>
        <p>
          Hotmart no permite pausar una suscripción. Si necesitas un descanso, cancela la renovación: conservas el acceso hasta el final
          del periodo que ya pagaste y, cuando quieras volver, eliges de nuevo tu plan.
        </p>
      </details>
      <details>
        <summary>Cambiar de plan</summary>
        <p>El cambio de plan se hace en tu cuenta de Hotmart, donde está tu forma de pago:</p>
        <ol>
          <li>
            Entra a{" "}
            <a href={HOTMART_PURCHASES} target="_blank" rel="noopener noreferrer">
              consumer.hotmart.com
            </a>
            .
          </li>
          <li>
            Abre <strong>Mis compras</strong> y elige Sanando con Hellen.
          </li>
          <li>Elige el plan nuevo, si aparece la opción.</li>
        </ol>
        <p>
          ¿No aparece? Escríbenos a <a href="mailto:privacidad@sanandoconhellen.com">privacidad@sanandoconhellen.com</a> y lo hacemos contigo,
          sin que pagues dos veces. Puedes comparar los planes en <a href="/#planes">Planes</a>.
        </p>
      </details>
    </div>
  );
}
