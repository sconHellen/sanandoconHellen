/**
 * "¿Qué necesitas hoy?" (redesign of 2026-12-06): content organised by emotional need. Each need
 * opens a "space" (one group of meditations) with ONE free meditation that anyone can listen to,
 * without email or card, with its suggested music only. Everything else needs a plan.
 *
 * Which meditation is free in each space is Hellen's choice: change `free` here.
 * [PENDIENTE: Hellen elige la meditación gratuita de cada espacio]
 */
export type SpaceTone = "lavender" | "celeste" | "rose" | "sand";

export interface Space {
  /** URL: /espacios/<slug> */
  slug: string;
  /** The need, as shown on the card. */
  need: string;
  line: string;
  /** Group title in content/meditations.json. */
  group: string;
  tone: SpaceTone;
  /** Meditation id that is open to everyone. */
  free: string;
}

export const SPACES: Space[] = [
  { slug: "dormir-mejor", need: "Dormir mejor", line: "Desconecta del día y descansa.", group: "Noches", tone: "lavender", free: "dormir" },
  { slug: "calmar-mi-ansiedad", need: "Calmar mi ansiedad", line: "Regresa al momento presente.", group: "Entrar en calma", tone: "celeste", free: "volver" },
  { slug: "sanar-mis-emociones", need: "Sanar mis emociones", line: "Un espacio para sentir y soltar.", group: "Sanar", tone: "rose", free: "piedra" },
  { slug: "manifestar-mis-suenos", need: "Manifestar mis sueños", line: "Reconecta con tus propósitos.", group: "Manifestar", tone: "sand", free: "proposito" },
  { slug: "empezar-bien-mi-dia", need: "Empezar bien mi día", line: "Cultiva gratitud y alegría.", group: "Mañanas cortas", tone: "lavender", free: "gratitud" },
  { slug: "conexion-espiritual", need: "Conexión espiritual", line: "Explora tu mundo interior.", group: "Espacio divino", tone: "celeste", free: "divino" },
];

/** The breathing space: one technique open to everyone (the square breathing). */
export const BREATHING_SPACE = { slug: "respirar", need: "Respirar", line: "Tu respiración es tu ancla.", tone: "celeste" as SpaceTone };

/** "Tu primera experiencia gratuita" on the landing (PDF, page 5). */
export const FREE_TRIAL_MEDITATION = "volver";

/** Meditations open to everyone. */
export const FREE_MEDITATIONS: readonly string[] = [...new Set([...SPACES.map((s) => s.free), FREE_TRIAL_MEDITATION])];

export const spaceBySlug = (slug: string) => SPACES.find((s) => s.slug === slug) ?? null;
export const spaceOfGroup = (group: string) => SPACES.find((s) => s.group === group) ?? null;
