/**
 * Gentle care notices before a practice (Hellen's "Antes de pagar y avisos", 2026-12-10), pure
 * and unit-tested. Which practice gets which notice is decided here, from the content itself.
 */
import type { Breathing } from "../../content/breathing.ts";

/** A hold of this many seconds or more makes a breathing "with retention". */
export const RETENTION_SECONDS = 6;

export type BreathingNotice = "intense" | "gentle";

/**
 * Intense or with retention (fast pumping, or holding the breath 6 s or more): the health notice,
 * always shown. Every other breathing: the gentle notice, which can be hidden per practice.
 */
export function breathingNotice(b: Pick<Breathing, "ph">): BreathingNotice {
  return b.ph.some((p) => p.k === "pump" || (p.k === "hold" && p.d >= RETENTION_SECONDS)) ? "intense" : "gentle";
}

/** Meditation groups whose meditations may bring up strong emotions (spaces Sanar mis emociones and Calmar mi ansiedad). */
export const EMOTIONAL_GROUPS: readonly string[] = ["Sanar", "Entrar en calma"];
export const isEmotional = (group: string) => EMOTIONAL_GROUPS.includes(group);

export const NOTICE_TEXT = {
  gentle: "Escucha a tu cuerpo. Si sientes mareo u hormigueo, vuelve a respirar normal y descansa. Nunca practiques manejando ni dentro del agua.",
  intense:
    "Consulta a tu médico antes de hacerla si estás embarazada o tienes epilepsia, problemas del corazón o de presión, crisis de pánico, glaucoma o una cirugía reciente.",
  emotional:
    "En esta meditación pueden aparecer emociones fuertes. Es normal. Si en algún momento es demasiado, haz pausa, abre los ojos y busca apoyo de alguien de confianza o de un profesional.",
} as const;

/** Browser key that hides the gentle notice of one breathing (a per-viewer convenience). */
export const hideKey = (breathingId: string) => `sch:aviso-oculto:${breathingId}`;
