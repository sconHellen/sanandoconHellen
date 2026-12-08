/**
 * Pure timing helpers for the meditation player (unit-tested): which line and chapter are
 * on screen at a time, whether Hellen is speaking (to duck the music) and time formatting.
 */

/** Index of the last entry whose start is ≤ t (entries sorted by start), or -1 before the first. */
export function indexAt(entries: readonly (readonly [number, ...unknown[]])[], t: number): number {
  let lo = 0;
  let hi = entries.length - 1;
  let found = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (entries[mid]![0] <= t) {
      found = mid;
      lo = mid + 1;
    } else hi = mid - 1;
  }
  return found;
}

/** Voice envelope: one character per half second, "1" while the voice speaks. */
export function speakingAt(env: string | undefined, t: number): boolean {
  if (!env || t < 0) return false;
  return env[Math.floor(t * 2)] === "1";
}

/** Music gain: lowered while the voice speaks (softer than Hellen's 0.45: the music was hard to hear). */
export const DUCKED = 0.6;
export const musicGainAt = (env: string | undefined, t: number) => (speakingAt(env, t) ? DUCKED : 1);

export function clock(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${ss}` : `${m}:${ss}`;
}

/** Splits Hellen's lines ("Texto <em>énfasis</em>.") into plain and emphasised parts, never HTML. */
export function emphasisParts(text: string): { text: string; em: boolean }[] {
  return text
    .split(/(<em>.*?<\/em>)/g)
    .filter(Boolean)
    .map((p) => (p.startsWith("<em>") ? { text: p.slice(4, -5), em: true } : { text: p.replace(/<[^>]*>/g, ""), em: false }))
    .filter((p) => p.text.length > 0);
}

/** Where to start: a saved position is offered only if it is meaningful (15 s in, 30 s before the end). */
export function resumePoint(saved: number | undefined, end: number): number {
  if (!saved || saved < 15 || saved > end - 30) return 0;
  return saved;
}
