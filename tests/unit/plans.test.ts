import { test } from "node:test";
import assert from "node:assert/strict";
import { PLANS, formatUsd, monthlyEquivalent } from "../../config/plans.ts";

test("prices match the landing design", () => {
  assert.equal(formatUsd(PLANS.basic_monthly.priceUsd), "7,90");
  assert.equal(formatUsd(PLANS.basic_yearly.priceUsd), "49");
  assert.equal(formatUsd(PLANS.premium_monthly.priceUsd), "14,90");
  assert.equal(formatUsd(PLANS.premium_yearly.priceUsd), "99");
});

test("yearly plans show the monthly equivalent from the design", () => {
  assert.equal(formatUsd(monthlyEquivalent(PLANS.basic_yearly.priceUsd)), "4,08");
  assert.equal(formatUsd(monthlyEquivalent(PLANS.premium_yearly.priceUsd)), "8,25");
});

test("personalised meditations: 25 USD alone, 65 USD the pack of 3", async () => {
  const { SERVICES, PLANS_ON_SALE } = await import("../../config/plans.ts");
  assert.equal(SERVICES.custom_meditation.priceUsd, 25);
  assert.equal(SERVICES.custom_pack.priceUsd, 65);
  assert.deepEqual(PLANS_ON_SALE, ["basic_monthly", "basic_yearly", "premium_yearly"]);
});

test("premium includes everything in basic", () => {
  for (const e of PLANS.basic_monthly.entitlements) assert.ok(PLANS.premium_monthly.entitlements.includes(e));
});

test("production offers: each plan has its own offer code and checkout link", async () => {
  const { PLANS, matchHotmart, checkoutHref } = await import("../../config/plans.ts");
  const expected: Record<string, string> = { basic_monthly: "yc23g95u", basic_yearly: "a0a6ror5", premium_monthly: "3kr9st7c", premium_yearly: "zsf0odvf" };
  for (const [key, off] of Object.entries(expected)) {
    assert.deepEqual(matchHotmart({ offerCode: off }, "production"), { kind: "plan", key });
    assert.equal(matchHotmart({ offerCode: off }, "sandbox"), null);
    assert.equal(checkoutHref(PLANS[key as keyof typeof PLANS], "#planes", "production"), `https://pay.hotmart.com/A108721332M?off=${off}`);
    assert.equal(checkoutHref(PLANS[key as keyof typeof PLANS], "#planes", "sandbox"), "#planes");
  }
});

test("the earlier 99 USD Premium yearly offer still counts as Premium yearly (existing subscribers)", async () => {
  const { matchHotmart } = await import("../../config/plans.ts");
  assert.deepEqual(matchHotmart({ offerCode: "cdkqp2yu" }, "production"), { kind: "plan", key: "premium_yearly" });
  assert.equal(matchHotmart({ offerCode: "cdkqp2yu" }, "sandbox"), null);
});
