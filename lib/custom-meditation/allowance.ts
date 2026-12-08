/**
 * How many personalised meditations Premium includes (decision of 2026-12-08), pure and unit-tested.
 *
 * - Premium monthly: one per paid month. Months are counted from the day the subscription started
 *   (the day Hotmart charges). A month not used is not carried over, so nobody can save several
 *   and ask for them at once.
 * - Premium yearly: twelve per year, at most one per month (same monthly cycles), with a counter.
 */

export const PREMIUM_PER_YEAR = 12;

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
  /** Start of the current monthly cycle: stored with the request, one request per cycle. */
  cycleStart: Date;
  /** When the next one can be asked for. */
  nextCycle: Date;
  /** The one of this cycle was already asked for. */
  usedThisCycle: boolean;
  /** Yearly plan only: counter for the current subscription year. */
  yearly: { used: number; total: number; left: number; renewsAt: Date } | null;
  canRequest: boolean;
}

export function premiumAllowance(
  sub: { period: "monthly" | "yearly"; startedAt: Date },
  usedCycleStarts: Date[],
  now: Date,
): PremiumAllowance {
  const k = cycleIndex(sub.startedAt, now);
  const cycleStart = addMonths(sub.startedAt, k);
  const nextCycle = addMonths(sub.startedAt, k + 1);
  const usedThisCycle = usedCycleStarts.some((d) => d.getTime() === cycleStart.getTime());
  let yearly: PremiumAllowance["yearly"] = null;
  if (sub.period === "yearly") {
    const yearStart = addMonths(sub.startedAt, Math.floor(k / 12) * 12);
    const renewsAt = addMonths(yearStart, 12);
    const used = usedCycleStarts.filter((d) => d >= yearStart && d < renewsAt).length;
    yearly = { used, total: PREMIUM_PER_YEAR, left: Math.max(0, PREMIUM_PER_YEAR - used), renewsAt };
  }
  return { cycleStart, nextCycle, usedThisCycle, yearly, canRequest: !usedThisCycle && (yearly ? yearly.left > 0 : true) };
}
