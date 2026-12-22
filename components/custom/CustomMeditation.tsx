"use client";

import { Allura } from "next/font/google";
import Link from "next/link";
import buttons from "@/components/Button.module.css";
import { CRISIS_RESOURCES, CUSTOM_MEDITATION } from "@/config/custom-meditation";
import { YEARLY_MIN_GAP_DAYS } from "@/lib/custom-meditation/allowance";
import type { Answers } from "@/lib/custom-meditation/form";
import { FormView } from "./FormView";
import styles from "./CustomMeditation.module.css";

const allura = Allura({ subsets: ["latin"], weight: "400", display: "swap" });

export interface CustomItemView {
  key: string;
  /** Shop order waiting for the brief: its order id (the form's slot). */
  orderId: string | null;
  /** "Compra del 3 dic 2026" / "Incluida en Premium · pedida el 3 dic 2026". */
  meta: string;
  /** Part of a pack of meditations. */
  pack: boolean;
  brief: {
    id: string;
    callName: string;
    intention: string;
    /** The form as sent; null once erased (6 months after delivery). */
    answers: Answers | null;
    dueLabel: string;
    delivered: boolean;
    crisis: boolean;
    /** Delivered as Hellen's package: it opens in its own page, with its scene. */
    scene: boolean;
    /** Delivered as an MP4 with images: a video player instead of the audio one. */
    video: boolean;
  } | null;
}

/** The way to «¿Quieres cambiar algo?» on the form's own page (owners, 2026-12-11). */
function ChangeLink({ id, delivered = false }: { id: string; delivered?: boolean }) {
  return (
    <p className={styles.small}>
      {delivered ? "¿Algo no quedó como esperabas?" : "¿Te equivocaste en algo?"}{" "}
      <Link href={`/miembros/formulario/${id}#cambio`}>Pedir un cambio</Link>
    </p>
  );
}

/** "Ver tu formulario": the sent form, in its own design, locked. */
function SentForm({ brief }: { brief: NonNullable<CustomItemView["brief"]> }) {
  return (
    <details className={styles.details}>
      <summary>{brief.answers ? "Ver tu formulario" : "Lo que le contaste"}</summary>
      {brief.answers ? (
        <div className={styles.sent}>
          <FormView answers={brief.answers} />
          <p className={styles.small}>Solo lo ven tú y el equipo de Hellen. Se borra 6 meses después de la entrega.</p>
        </div>
      ) : (
        <p className={styles.quote}>{brief.intention}</p>
      )}
      <p className={styles.small}>
        <Link href={`/miembros/formulario/${brief.id}`}>Abrir el formulario en su propia página</Link>
      </p>
    </details>
  );
}

/** What Premium lets the person ask for this month (decision of 2026-12-08). */
export interface PremiumView {
  period: "monthly" | "yearly";
  canRequest: boolean;
  waitingPayment: boolean;
  /** Date the next one opens. */
  nextLabel: string;
  yearly: { left: number; total: number; renewsLabel: string } | null;
}

/** Warm message with help lines, shown at once when the text contains crisis language (brief §9). */
export function CrisisHelp() {
  return (
    <div className={styles.crisis} role="alert">
      <h3>Gracias por confiar esto a Hellen</h3>
      <p>
        Lo que cuentas es importante y no tienes que vivirlo en soledad. Si en algún momento sientes que puedes hacerte daño,
        busca ayuda ahora mismo: habla con alguien de confianza o llama a una de estas líneas.
      </p>
      <ul>
        {CRISIS_RESOURCES.map((r) => (
          <li key={r.country}>
            <b>{r.country}:</b> {r.line}
          </li>
        ))}
      </ul>
      <p>Hellen recibió tu mensaje y lo verá con prioridad. Las meditaciones acompañan, pero no sustituyen la atención médica ni psicológica.</p>
    </div>
  );
}

/** The way to Hellen's form (its own page: /miembros/personalizada/<order id | premium>). */
function FormLink({ slot, pack = false }: { slot: string; pack?: boolean }) {
  return (
    <>
      <p className={styles.invite}>
        Gracias por regalarte este momento. Para crear tu meditación necesito conocerte un poquito: cuéntame cómo llegas hoy, qué te gustaría
        sanar o soltar y qué intención quieres sembrar. No necesitas tenerlo todo claro; escríbeme desde el corazón y yo te leeré con calma y
        con cariño.
      </p>
      <p className={`${styles.signature} ${allura.className}`}>Con amor, Hellen</p>
      <Link className={buttons.primary} href={`/miembros/personalizada/${slot}`}>
        Completar el formulario
      </Link>
      <p className={styles.small}>
        Tu meditación estará lista a más tardar {CUSTOM_MEDITATION.dueDays} días después de enviarlo.{" "}
        {slot === "premium" ? "Incluida en tu Premium." : pack ? "Un formulario por cada meditación del paquete." : "Solo se puede enviar una vez."}
      </p>
    </>
  );
}

function PremiumCard({ premium, defaultName }: { premium: PremiumView; defaultName: string }) {
  const y = premium.yearly;
  return (
    <article className={styles.card} aria-labelledby="premium-personalizada">
      <h3 id="premium-personalizada">
        {premium.canRequest
          ? y
            ? `Dispones de ${y.left === 1 ? "1 meditación personalizada" : `${y.left} meditaciones personalizadas`}`
            : "Pide tu meditación de este mes"
          : "Incluida en tu Premium"}
      </h3>
      <p className={styles.meta}>
        {y
          ? `Te ${y.left === 1 ? "queda 1" : `quedan ${y.left}`} de ${y.total} este año, con un formulario para cada una. Puedes pedir una cada ${YEARLY_MIN_GAP_DAYS} días: cada una la crea y revisa Hellen, a mano.`
          : "Una meditación creada para ti cada mes de tu suscripción."}
      </p>
      {premium.canRequest ? (
        <FormLink slot="premium" />
      ) : premium.waitingPayment ? (
        <p>Tu último pago está pendiente. La meditación de este mes se abre cuando Hotmart lo confirme.</p>
      ) : y && y.left === 0 ? (
        <p>
          Ya pediste las {y.total} de este año. Se renuevan el <b>{y.renewsLabel}</b>.
        </p>
      ) : y ? (
        <p>
          Podrás pedir la siguiente el <b>{premium.nextLabel}</b>.
        </p>
      ) : (
        <p>
          Ya pediste la de este mes. La próxima se abre el <b>{premium.nextLabel}</b>.
        </p>
      )}
    </article>
  );
}

/**
 * "Tu meditación personalizada" in Mi espacio: what Premium includes this month, and each
 * meditation (shop or Premium) with its form, the wait or the finished audio. Only the owner
 * sees them: they are never listed anywhere else.
 */
export function CustomMeditation({ items, premium, defaultName }: { items: CustomItemView[]; premium: PremiumView | null; defaultName: string }) {
  return (
    <div className={styles.list}>
      {premium ? <PremiumCard premium={premium} defaultName={defaultName} /> : null}
      {items.map((o) => (
        <article key={o.key} className={styles.card}>
          {!o.brief ? (
            <>
              <h3>{o.pack ? "Pide tu próxima meditación del paquete" : "Cuéntale a Hellen qué quieres trabajar"}</h3>
              <p className={styles.meta}>{o.meta}</p>
              {o.orderId ? <FormLink slot={o.orderId} pack={o.pack} /> : null}
            </>
          ) : o.brief.delivered ? (
            <>
              <h3>Tu meditación, {o.brief.callName}</h3>
              <p className={styles.meta}>
                {o.meta} · Creada por Hellen solo para ti. Escúchala las veces que quieras; no la escuches mientras conduces.
              </p>
              {o.brief.scene ? (
                <p>
                  <Link className={buttons.primary} href={`/miembros/mi-meditacion/${o.brief.id}`}>
                    Escuchar tu meditación
                  </Link>
                </p>
              ) : o.brief.video ? (
                <video
                  className={styles.video}
                  controls
                  controlsList="nodownload noremoteplayback"
                  disableRemotePlayback
                  playsInline
                  preload="metadata"
                  onContextMenu={(e) => e.preventDefault()}
                  src={`/api/media/personalizada/${o.brief.id}`}
                  data-custom-video
                >
                  Tu navegador no puede reproducir este video.
                </video>
              ) : (
                <audio className={styles.audio} controls controlsList="nodownload" preload="none" src={`/api/media/personalizada/${o.brief.id}`}>
                  Tu navegador no puede reproducir este audio.
                </audio>
              )}
              <SentForm brief={o.brief} />
              <ChangeLink id={o.brief.id} delivered />
            </>
          ) : (
            <>
              <h3>Hellen está creando tu meditación</h3>
              <p className={styles.meta}>{o.meta}</p>
              <p>
                Estará lista <b>a más tardar el {o.brief.dueLabel}</b>. Te avisaremos por correo.
              </p>
              {o.brief.crisis ? <CrisisHelp /> : null}
              <SentForm brief={o.brief} />
              <ChangeLink id={o.brief.id} />
            </>
          )}
        </article>
      ))}
    </div>
  );
}
