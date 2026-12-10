/**
 * The personalised-meditation form (Hellen's design of 2026-12-08): five sections of questions.
 * One definition serves the page, the server validation and the admin view, so a question or an
 * option is changed here only. Pure module (unit-tested).
 */
import { CUSTOM_MEDITATION } from "../../config/custom-meditation.ts";

export type Field =
  | { kind: "text"; id: string; label: string; ph: string; optional?: boolean; type?: "text" | "email"; max?: number }
  | { kind: "area"; id: string; label: string; ph: string; optional?: boolean; max?: number }
  | { kind: "choice"; id: string; label: string; options: readonly string[]; multi?: boolean; hint?: string }
  | { kind: "check"; id: string; label: string };

export interface Section {
  n: number;
  title: string;
  sub: string;
  fields: Field[];
}

export const FORM_SECTIONS: Section[] = [
  {
    n: 1,
    title: "Sobre ti",
    sub: "Para que la meditación te hable directamente",
    fields: [
      { kind: "text", id: "nombre", label: "¿Cómo quieres que te llame?", ph: "Tu nombre", max: CUSTOM_MEDITATION.maxCallName },
      { kind: "text", id: "pron", label: "¿Cómo se pronuncia?", ph: "Solo si es un nombre poco común", optional: true, max: 120 },
      { kind: "choice", id: "trato", label: "¿Cómo prefieres que te hable?", options: ["En femenino", "En masculino", "De forma neutra"] },
      { kind: "text", id: "pais", label: "¿Desde qué país me escuchas?", ph: "Ej.: México, España, Costa Rica…", max: 80 },
      { kind: "text", id: "correo", label: "Correo para enviarte tu meditación", ph: "tucorreo@ejemplo.com", type: "email", max: 254 },
    ],
  },
  {
    n: 2,
    title: "Tu intención",
    sub: "El corazón de tu meditación",
    fields: [
      {
        kind: "choice",
        id: "proposito",
        label: "¿Para qué quieres esta meditación?",
        options: ["Dormir mejor", "Calmar la ansiedad", "Soltar a alguien", "Sanar con mamá o papá", "Amor propio", "Manifestar", "Conexión espiritual", "Empezar bien el día", "Otro"],
      },
      { kind: "area", id: "vida", label: "¿Qué está pasando en tu vida ahora?", ph: "Unas líneas bastan. Lo que quieras compartir." },
      { kind: "choice", id: "hoy", label: "¿Cómo te sientes hoy?", options: ["Ansiedad", "Tristeza", "Cansancio", "Enojo", "Miedo", "Confusión", "Vacío", "Bien, quiero crecer"], multi: true },
      { kind: "area", id: "hoy_txt", label: "Cuéntalo con tus palabras", ph: "Lo que sientes hoy, como te salga…", optional: true },
      { kind: "choice", id: "despues", label: "¿Cómo te gustaría sentirte al terminar?", options: ["En calma", "Con paz", "Con amor", "Con fuerza", "Con claridad", "Con alegría", "Libre", "Con esperanza"], multi: true },
      { kind: "area", id: "despues_txt", label: "Cuéntalo con tus palabras", ph: "Cómo te imaginas al terminar…", optional: true },
      { kind: "text", id: "frase", label: "Una frase que te gustaría escuchar", ph: "Ej.: «Merezco descansar»", optional: true, max: 200 },
    ],
  },
  {
    n: 3,
    title: "Tu momento",
    sub: "Para crearla a tu medida",
    fields: [
      { kind: "choice", id: "duracion", label: "Duración", options: ["Unos 10 min", "Unos 15–20 min", "Unos 25–30 min"] },
      { kind: "choice", id: "momento", label: "¿Cuándo la vas a escuchar?", options: ["Al despertar", "Durante el día", "Antes de dormir"] },
      { kind: "choice", id: "exp", label: "¿Has meditado antes?", options: ["Nunca", "A veces", "Con frecuencia"] },
    ],
  },
  {
    n: 4,
    title: "Tu paisaje interior",
    sub: "Imágenes que te hacen bien",
    fields: [
      { kind: "choice", id: "lugar", label: "¿Dónde te sientes en paz?", options: ["Playa", "Bosque", "Montaña", "Cielo estrellado", "Un jardín", "Mi casa", "Otro"], multi: true },
      { kind: "text", id: "lugar_txt", label: "¿Hay un lugar especial para ti?", ph: "Ej.: la casa de mi abuela, el río de mi infancia, otro lugar…", optional: true, max: 300 },
      { kind: "choice", id: "espiritual", label: "En lo espiritual, prefieres…", options: ["Ángeles y lo divino", "Dios", "Algo neutral, sin creencias", "Me da igual", "Otro"] },
      { kind: "text", id: "esp_txt", label: "Si elegiste «Otro», cuéntame", ph: "Ej.: la Virgen, el universo, mis ancestros…", optional: true, max: 300 },
      { kind: "text", id: "evitar", label: "¿Algo que prefieras que no aparezca?", ph: "Ej.: el mar, temas de familia, una pérdida reciente", optional: true, max: 300 },
    ],
  },
  {
    n: 5,
    title: "Tu bienestar",
    sub: "Para cuidarte en cada respiración",
    fields: [
      { kind: "choice", id: "salud", label: "¿Tienes asma, embarazo o alguna condición del corazón?", options: ["No", "Sí", "Prefiero no decir"], hint: "Si es así, usaré respiraciones suaves" },
      { kind: "check", id: "aviso", label: "Entiendo que mi meditación es de bienestar y no sustituye un tratamiento médico ni psicológico." },
      {
        kind: "check",
        id: "datos",
        label: "Doy mi permiso para que Hellen use lo que compartí sobre cómo me siento solo para crear mi meditación. No se comparte con nadie y se borra 6 meses después de la entrega.",
      },
    ],
  },
];

export const FORM_FIELDS: Field[] = FORM_SECTIONS.flatMap((s) => s.fields);

/** Answers as stored: text fields as strings, choices as lists (one item for single choice). */
export type Answers = Record<string, string | string[]>;

export type AnswersResult =
  | { ok: true; callName: string; email: string; answers: Answers; summary: string; freeText: string }
  | { ok: false; error: string; field: string };

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const AREA_MAX = 1500;

const clean = (v: unknown) =>
  typeof v === "string"
    ? v
        .replace(/\r\n?/g, "\n")
        .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
        .replace(/\n{3,}/g, "\n\n")
        .trim()
    : "";

const ERRORS: Record<string, string> = {
  nombre: "Escribe cómo quieres que Hellen te llame.",
  trato: "Elige cómo prefieres que te hable.",
  pais: "Cuéntale desde qué país la escuchas.",
  correo: "Escribe un correo válido para enviarte tu meditación.",
  proposito: "Elige para qué quieres esta meditación.",
  vida: "Cuéntale en unas líneas qué está pasando en tu vida.",
  hoy: "Elige al menos una opción de cómo te sientes hoy.",
  despues: "Elige al menos una opción de cómo te gustaría sentirte al terminar.",
  duracion: "Elige la duración.",
  momento: "Elige cuándo la vas a escuchar.",
  exp: "Cuéntale si has meditado antes.",
  lugar: "Elige al menos un lugar donde te sientes en paz.",
  espiritual: "Elige qué prefieres en lo espiritual.",
  salud: "Responde la pregunta sobre asma, embarazo o el corazón.",
  aviso: "Marca la casilla del aviso de bienestar para continuar.",
  datos: "Marca la casilla del permiso para usar tus respuestas para continuar.",
};

/** Validates the form (`get` reads a single value, `getAll` a list, as FormData does). */
export function validateAnswers(get: (k: string) => unknown, getAll: (k: string) => unknown[]): AnswersResult {
  const answers: Answers = {};
  for (const f of FORM_FIELDS) {
    const fail = (error = ERRORS[f.id] ?? "Revisa esta respuesta.") => ({ ok: false as const, error, field: f.id });
    if (f.kind === "text" || f.kind === "area") {
      let v = clean(get(f.id));
      if (f.kind === "text") v = v.replace(/\s+/g, " ");
      const max = f.max ?? AREA_MAX;
      if (!v && !f.optional) return fail();
      if (v.length > max) return fail(`«${f.label}» puede tener hasta ${max} caracteres.`);
      if (f.id === "correo" && !EMAIL.test(v)) return fail();
      if (f.id === "vida" && v.length < 10) return fail();
      if (v) answers[f.id] = v;
    } else if (f.kind === "choice") {
      const picked = [...new Set(getAll(f.id).filter((x): x is string => typeof x === "string"))];
      if (!picked.length || picked.some((p) => !f.options.includes(p)) || (!f.multi && picked.length > 1)) return fail();
      answers[f.id] = f.options.filter((o) => picked.includes(o)); // in the form's order
    } else {
      if (get(f.id) !== "on") return fail();
      answers[f.id] = "sí";
    }
  }
  const callName = answers.nombre as string;
  const email = (answers.correo as string).toLowerCase();
  answers.correo = email;
  return { ok: true, callName, email, answers, summary: summarize(answers), freeText: freeTextOf(answers) };
}

/** Everything the person wrote in their own words (what moderation reads). */
export function freeTextOf(a: Answers): string {
  return FORM_FIELDS.filter((f) => (f.kind === "text" || f.kind === "area") && f.id !== "correo" && f.id !== "nombre")
    .map((f) => a[f.id])
    .filter((v): v is string => typeof v === "string" && v.length > 0)
    .join("\n");
}

/** Short readable version, kept with the request (what Hellen and the person see at a glance). */
export function summarize(a: Answers): string {
  const list = (id: string) => (Array.isArray(a[id]) ? (a[id] as string[]).join(", ") : "");
  const text = (id: string) => (typeof a[id] === "string" ? (a[id] as string) : "");
  return [
    `Para: ${list("proposito")}`,
    text("vida"),
    `Hoy: ${list("hoy")}${text("hoy_txt") ? `. ${text("hoy_txt")}` : ""}`,
    `Al terminar: ${list("despues")}${text("despues_txt") ? `. ${text("despues_txt")}` : ""}`,
  ]
    .filter(Boolean)
    .join("\n");
}

/** Label and readable value of each answered question, in form order (admin view, export). */
export function answerRows(a: Answers): { section: string; label: string; value: string }[] {
  return FORM_SECTIONS.flatMap((s) =>
    s.fields.flatMap((f) => {
      const v = a[f.id];
      if (v === undefined || f.kind === "check") return [];
      return [{ section: s.title, label: f.label, value: Array.isArray(v) ? v.join(", ") : v }];
    }),
  );
}
