import type { Metadata } from "next";
import { desc, eq } from "drizzle-orm";
import buttons from "@/components/Button.module.css";
import { ChatIcon } from "@/components/icons";
import { whatsappHref, WHATSAPP_DISPLAY } from "@/config/contact";
import { PREMIUM_SESSION_DISCOUNT, SERVICES, checkoutHref, formatUsd } from "@/config/plans";
import { getDb } from "@/db/client";
import { orders } from "@/db/schema";
import { fmtDate, label, ORDER_STATUS_LABEL, SERVICE_LABEL } from "@/lib/admin/format";
import { requireMember } from "@/lib/auth/session";
import styles from "../members.module.css";

export const metadata: Metadata = { title: "Sesiones 1 a 1" };

export default async function SessionsTab() {
  const member = await requireMember();
  const premium = member.entitlements.has("community");
  const mine = await getDb()
    .select({ id: orders.id, service: orders.serviceKey, status: orders.status, createdAt: orders.createdAt })
    .from(orders)
    .where(eq(orders.userId, member.userId))
    .orderBy(desc(orders.createdAt));
  const price = SERVICES.one_on_one.priceUsd ?? 0;

  return (
    <>
      <header className={styles.intro}>
        <span className="eyebrow">Sesiones uno a uno</span>
        <h1>Un acompañamiento hecho para ti</h1>
        <p className="lead">
          Una hora por videollamada para conversar, respirar y meditar con Hellen, desde tu casa. Te quedas con la grabación.
        </p>
      </header>

      <section className={styles.section} aria-labelledby="reservar">
        <h2 id="reservar">Reservar una sesión</h2>
        <div className={styles.tiles}>
          <div className={styles.tile}>
            <strong>{formatUsd(price)} USD</strong>
            <span>
              {premium
                ? `Con Premium pagas ${Math.round(PREMIUM_SESSION_DISCOUNT * 100)} % menos.`
                : `Con Premium pagas ${Math.round(PREMIUM_SESSION_DISCOUNT * 100)} % menos en cada sesión.`}
            </span>
            <a className={`${buttons.primary} ${buttons.small} ${styles.cta}`} href={checkoutHref(SERVICES.one_on_one, "/#uno-a-uno")}>
              Reservar mi sesión
            </a>
          </div>
          <div className={styles.tile}>
            <strong>¿Tienes dudas?</strong>
            <span>Escríbele a Hellen por WhatsApp: {WHATSAPP_DISPLAY}</span>
            <a className={`${buttons.outline} ${buttons.small} ${styles.cta}`} href={whatsappHref("Hola, Hellen. Tengo una pregunta sobre las sesiones 1 a 1.")} target="_blank" rel="noopener noreferrer">
              <ChatIcon /> Escribir por WhatsApp
            </a>
          </div>
        </div>
      </section>

      <section className={styles.section} aria-labelledby="pedidos">
        <h2 id="pedidos">Tus pedidos</h2>
        {mine.length ? (
          <ul className={styles.tiles} style={{ listStyle: "none", padding: 0, margin: 0 }}>
            {mine.map((o) => (
              <li key={o.id} className={styles.tile}>
                <strong>{label(SERVICE_LABEL, o.service)}</strong>
                <span>
                  {label(ORDER_STATUS_LABEL, o.status)} · {fmtDate(o.createdAt, false)}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className={styles.meta}>Todavía no tienes sesiones ni meditaciones personalizadas compradas.</p>
        )}
      </section>
    </>
  );
}
