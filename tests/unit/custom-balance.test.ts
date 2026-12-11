import assert from "node:assert/strict";
import test from "node:test";
import { balanceLine, cannotBuyYet, customBalance } from "../../lib/custom-meditation/balance.ts";

const yearly = (left: number) => ({ period: "yearly" as const, usedThisCycle: false, yearlyLeft: left });

test("pack of 3 with one asked for: 2 left, cannot buy another yet", () => {
  const b = customBalance({ shopOpen: 2, premium: null });
  assert.deepEqual(b, { shop: 2, premium: 0, left: 2, canBuy: false });
  assert.equal(balanceLine(b, null), "Te quedan 2 meditaciones personalizadas por pedir.");
  assert.match(cannotBuyYet(b), /Todavía tienes 2 meditaciones por pedir/);
});

test("every one asked for (Basic or no plan): can buy again", () => {
  const b = customBalance({ shopOpen: 0, premium: null });
  assert.equal(b.canBuy, true);
  assert.equal(balanceLine(b, null), null);
});

test("Premium yearly counts its 3 apart from what was bought before", () => {
  const b = customBalance({ shopOpen: 1, premium: yearly(3) });
  assert.deepEqual(b, { shop: 1, premium: 3, left: 4, canBuy: false });
  assert.equal(balanceLine(b, "yearly"), "Te quedan 4 meditaciones personalizadas por pedir: 1 de tu compra y 3 de Premium.");
});

test("Premium yearly with none left (even waiting the 15 days is still 'left'): buy only at 0", () => {
  assert.equal(customBalance({ shopOpen: 0, premium: yearly(0) }).canBuy, true);
  assert.equal(customBalance({ shopOpen: 0, premium: yearly(1) }).canBuy, false);
});

test("Premium monthly: this month's counts until it is asked for", () => {
  assert.equal(customBalance({ shopOpen: 0, premium: { period: "monthly", usedThisCycle: false, yearlyLeft: null } }).left, 1);
  const used = customBalance({ shopOpen: 0, premium: { period: "monthly", usedThisCycle: true, yearlyLeft: null } });
  assert.equal(used.canBuy, true);
  assert.equal(balanceLine(customBalance({ shopOpen: 1, premium: { period: "monthly", usedThisCycle: false, yearlyLeft: null } }), "monthly"), "Te quedan 2 meditaciones personalizadas por pedir: 1 de tu compra y la de este mes de Premium.");
});

test("singular wording", () => {
  const b = customBalance({ shopOpen: 1, premium: null });
  assert.equal(balanceLine(b, null), "Te queda 1 meditación personalizada por pedir.");
  assert.match(cannotBuyYet(b), /Todavía tienes 1 meditación por pedir\. Cuando le cuentes a Hellen qué quieres trabajar en ella/);
});
