/** Server-side validation of the personalised-meditation form (pure; unit-tested). */
import { CUSTOM_MEDITATION } from "../../config/custom-meditation.ts";

export type BriefInput = { callName: string; intention: string };
export type BriefResult = { ok: true; value: BriefInput } | { ok: false; error: string };

const clean = (v: unknown) =>
  typeof v === "string"
    ? v
        .replace(/\r\n?/g, "\n")
        .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
        .trim()
    : "";

export function validateBrief(raw: { callName: unknown; intention: unknown }): BriefResult {
  const callName = clean(raw.callName).replace(/\s+/g, " ");
  const intention = clean(raw.intention).replace(/\n{3,}/g, "\n\n");
  const c = CUSTOM_MEDITATION;
  if (!callName) return { ok: false, error: "Escribe cómo te gustaría que Hellen te llame." };
  if (callName.length > c.maxCallName) return { ok: false, error: `El nombre puede tener hasta ${c.maxCallName} caracteres.` };
  if (intention.length < c.minIntention) return { ok: false, error: "Cuéntale a Hellen un poco más sobre lo que te gustaría trabajar." };
  if (intention.length > c.maxIntention) return { ok: false, error: `El texto puede tener hasta ${c.maxIntention} caracteres.` };
  return { ok: true, value: { callName, intention } };
}

/** Deadline: `dueDays` after the brief. */
export function dueDate(briefAt: Date): Date {
  return new Date(briefAt.getTime() + CUSTOM_MEDITATION.dueDays * 86_400_000);
}

/** Whole days left until the deadline (negative when late). */
export function daysLeft(dueAt: Date, now: Date): number {
  return Math.ceil((dueAt.getTime() - now.getTime()) / 86_400_000);
}

/** Extension of an uploaded file name when it is an accepted audio format, else null. */
export function uploadExtension(fileName: string): string | null {
  const ext = fileName.toLowerCase().match(/\.([a-z0-9]+)$/)?.[1];
  return ext && Object.hasOwn(CUSTOM_MEDITATION.uploadTypes, ext) ? ext : null;
}
