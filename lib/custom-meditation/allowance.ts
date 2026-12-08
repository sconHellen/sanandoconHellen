/**
 * How many personalised meditations Premium includes (decision of 2026-12-08), pure and unit-tested.
 *
 * - Premium monthly: one per paid month. Months are counted from the day the subscription started
 *   (the day Hotmart charges). A month not used is not carried over, so nobody can save several
 *   and ask for them at once.
 * - Premium yearly: three per subscription year (twelve until Hellen's plans of 2026-12-08), with at least 15 days between one request and
 *   the next (Hellen, 2026-12-08: each one is made and checked by a person), with a counter.
 */

export const PREMIUM_PER_YEAR = 3;
/** Yearly plan: minimum days between two requests. */
export const YEARLY_MIN_GAP_DAYS = 15;
const DAY = 86_400_000;

/** `date` plus `months` calendar months, keeping the day (31 Jan + 1 → 28/29 Feb). */
export function addMonths(date: Date, months: number): Date {
  const d = new Date(date.getTime());
  const day = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + months);
  const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(day, last));
  return d;
}

/** Index (0, 1, 2…) of the monthly cycle that contains `now`, counted from `anchor`. */
export function cycleIndex(anchor: Date, now: Date): number {
  if (now < anchor) return 0;
  let k = (now.getUTCFullYear() - anchor.getUTCFullYear()) * 12 + (now.getUTCMonth() - anchor.getUTCMonth());
  while (k > 0 && addMonths(anchor, k) > now) k--;
  while (addMonths(anchor, k + 1) <= now) k++;
  return Math.max(0, k);
}

export interface PremiumAllowance {
  /**
   * Key of the request that can be made now (stored with it; unique per subscription, so two
   * clicks at once cannot both count). Monthly: start of the monthly cycle. Yearly: the day the
   * current 15-day window opened.
   */
  cycleStart: Date;
  /** When the next one can be asked for. */
  nextCycle: Date;
  /** The current one was already asked for (or, yearly, the 15 days have not passed yet). */
  usedThisCycle: boolean;
  /** Yearly plan only: counter for the current subscription year. */
  yearly: { used: number; total: number; left: number; renewsAt: Date } | null;
  canRequest: boolean;
}

export interface UsedRequest {
  cycleStart: Date;
  briefAt: Date;
}

export function premiumAllowance(sub: { period: "monthly" | "yearly"; startedAt: Date }, used: UsedRequest[], now: Date): PremiumAllowance {
  const k = cycleIndex(sub.startedAt, now);
  if (sub.period === "monthly") {
    const cycleStart = addMonths(sub.startedAt, k);
    const usedThisCycle = used.some((u) => u.cycleStart.getTime() === cycleStart.getTime());
    return { cycleStart, nextCycle: addMonths(sub.startedAt, k + 1), usedThisCycle, yearly: null, canRequest: !usedThisCycle };
  }
  const yearStart = addMonths(sub.startedAt, Math.floor(k / 12) * 12);
  const renewsAt = addMonths(yearStart, 12);
  const usedYear = used.filter((u) => u.cycleStart >= yearStart && u.cycleStart < renewsAt).length;
  const left = Math.max(0, PREMIUM_PER_YEAR - usedYear);
  const last = used.reduce<Date | null>((m, u) => (!m || u.briefAt > m ? u.briefAt : m), null);
  const gapEnds = last ? new Date(last.getTime() + YEARLY_MIN_GAP_DAYS * DAY) : sub.startedAt;
  const opens = gapEnds > yearStart ? gapEnds : yearStart;
  const yearly = { used: usedYear, total: PREMIUM_PER_YEAR, left, renewsAt };
  if (left === 0) {
    const next = gapEnds > renewsAt ? gapEnds : renewsAt;
    return { cycleStart: opens, nextCycle: next, usedThisCycle: true, yearly, canRequest: false };
  }
  const waiting = now < opens;
  return { cycleStart: opens, nextCycle: opens, usedThisCycle: waiting, yearly, canRequest: !waiting };
}
