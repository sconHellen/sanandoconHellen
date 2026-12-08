/** Deadlines and upload checks of the personalised meditation (pure; unit-tested). The form itself: ./form.ts. */
import { CUSTOM_MEDITATION } from "../../config/custom-meditation.ts";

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
