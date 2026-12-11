/**
 * How many personalised meditations a member can still ask for, and whether they may buy more
 * (Hellen, 2026-12-11). Behind each one there is a real person composing it, so nobody stacks
 * packs: a new one can be bought only once every meditation already owned has been asked for
 * (its form sent). What Premium includes is counted apart from what was bought in the shop.
 */
export interface BalanceInput {
  /** Meditations bought in the shop and not asked for yet (open slots of orders not expired). */
  shopOpen: number;
  /** Premium, when the plan includes them. */
  premium: { period: "monthly" | "yearly"; usedThisCycle: boolean; yearlyLeft: number | null } | null;
}

export interface Balance {
  shop: number;
  /** Yearly: left this year. Monthly: this month's, if not asked for yet. */
  premium: number;
  left: number;
  canBuy: boolean;
}

export function customBalance({ shopOpen, premium }: BalanceInput): Balance {
  const shop = Math.max(0, shopOpen);
  const fromPremium = !premium ? 0 : premium.period === "yearly" ? Math.max(0, premium.yearlyLeft ?? 0) : premium.usedThisCycle ? 0 : 1;
  const left = shop + fromPremium;
  return { shop, premium: fromPremium, left, canBuy: left === 0 };
}

/** "Te quedan 3 meditaciones personalizadas por pedir · 2 de tu compra y 1 de Premium". */
export function balanceLine(b: Balance, premiumPeriod: "monthly" | "yearly" | null): string | null {
  if (b.left === 0) return null;
  const n = b.left === 1 ? "Te queda 1 meditación personalizada por pedir" : `Te quedan ${b.left} meditaciones personalizadas por pedir`;
  if (b.shop && b.premium) {
    const shop = `${b.shop} de tu compra`;
    const prem = premiumPeriod === "monthly" ? "la de este mes de Premium" : `${b.premium} de Premium`;
    return `${n}: ${shop} y ${prem}.`;
  }
  return `${n}.`;
}

/** Why the shop does not sell another one yet (shown instead of the buy buttons). */
export function cannotBuyYet(b: Balance): string {
  const n = b.left === 1 ? "1 meditación" : `${b.left} meditaciones`;
  return `Todavía tienes ${n} por pedir. Cuando le cuentes a Hellen qué quieres trabajar en ${b.left === 1 ? "ella" : "todas"}, podrás comprar otra.`;
}
