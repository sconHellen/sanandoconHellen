/**
 * Hotmart webhook logic, tested with the official v2.0.0 sample payloads
 * (tests/fixtures/hotmart, copied from developers.hotmart.com on 2026-11-29).
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PLANS, SERVICES, matchHotmart } from "../../config/plans.ts";
import { deriveEntitlements, planEffects } from "../../lib/hotmart/effects.ts";
import { extractFacts, minimizePayload, parseHotmartEvent, type HotmartEvent } from "../../lib/hotmart/events.ts";
import { hottokMatches } from "../../lib/hotmart/hottok.ts";

const fixture = (name: string) => JSON.parse(readFileSync(new URL(`../fixtures/hotmart/${name}.json`, import.meta.url), "utf8"));
const parse = (raw: unknown): HotmartEvent => {
  const r = parseHotmartEvent(raw);
  assert.ok(r.ok, r.ok ? "" : r.error);
  return r.event;
};
const withEvent = (raw: Record<string, unknown>, event: string) => parse({ ...raw, event });
const NOW = new Date("2026-11-29T12:00:00Z");

// Sandbox references used by the official samples (offer n82b9jqz / plan 711459; switch plans; service product).
PLANS.premium_monthly.hotmart.sandbox = { productId: "213344", planId: "711459", offerCode: "n82b9jqz", checkoutUrl: "https://pay.hotmart.com/x" };
PLANS.basic_monthly.hotmart.sandbox = { productId: "4116023", planId: "707635", offerCode: "py01ycdp", checkoutUrl: "" };
PLANS.basic_yearly.hotmart.sandbox = { productId: "4756866", planId: "827121", offerCode: "gp2z4nti", checkoutUrl: "" };
SERVICES.one_on_one.hotmart.sandbox = { productId: "999001", planId: "", offerCode: "sesion11", checkoutUrl: "" };

test("hottok: constant-time match, rejects missing or different tokens", () => {
  assert.equal(hottokMatches("abc123", "abc123"), true);
  assert.equal(hottokMatches(" abc123 ", "abc123"), true);
  assert.equal(hottokMatches("abc124", "abc123"), false);
  assert.equal(hottokMatches("", "abc123"), false);
  assert.equal(hottokMatches("abc123", ""), false);
  assert.equal(hottokMatches(null, "abc123"), false);
});

test("parse: validates the envelope", () => {
  assert.equal(parseHotmartEvent(null).ok, false);
  assert.equal(parseHotmartEvent({ event: "PURCHASE_APPROVED", data: {} }).ok, false); // no id
  assert.equal(parseHotmartEvent({ id: "1", data: {} }).ok, false); // no event
  assert.equal(parseHotmartEvent({ id: "1", event: "X" }).ok, false); // no data
  const e = parse(fixture("purchase"));
  assert.equal(e.id, "1234567890123456789");
  assert.equal(e.version, "2.0.0");
});

test("facts: the same fields are found in every event shape", () => {
  const p = extractFacts(parse(fixture("purchase")));
  assert.deepEqual([p.email, p.subscriberCode, p.transaction, p.offerCode, p.planId, p.productId], ["buyer@email.com", "12133421", "HP02316330308193", "n82b9jqz", "711459", "213344"]);
  assert.equal(p.dateNextCharge?.toISOString(), new Date(1736337600000).toISOString());
  const c = extractFacts(parse(fixture("subscription-cancellation")));
  assert.deepEqual([c.email, c.subscriberCode, c.planId], ["subscriber@email.com", "QO4THU04", "460805"]);
  const s = extractFacts(parse(fixture("switch-plan")));
  assert.deepEqual([s.email, s.subscriberCode, s.offerCode, s.planId], ["email@hotmart.com", "AT3IV3RX", "py01ycdp", "707635"]);
  const u = extractFacts(parse(fixture("update-charge-date")));
  assert.equal(u.subscriberCode, "QG5LHFHP");
  assert.equal(u.dateNextCharge?.toISOString(), "2022-09-01T12:00:00.000Z"); // ISO string in this event
});

test("GDPR: stored payload drops address, document, phone, payment and commissions", () => {
  const raw = JSON.stringify(minimizePayload(parse(fixture("purchase"))));
  for (const secret of ["Avenida Assis", "\"123456789\"", "999999999", "pix", "billet", "commissions", "Producer Name", "affiliate"]) {
    assert.ok(!raw.includes(secret), `leaked: ${secret}`);
  }
  assert.ok(raw.includes("buyer@email.com") && raw.includes("HP02316330308193") && raw.includes("n82b9jqz"));
});

test("matching: offer code first, then plan id; product id alone only for services", () => {
  assert.deepEqual(matchHotmart({ offerCode: "n82b9jqz" }, "sandbox"), { kind: "plan", key: "premium_monthly" });
  assert.deepEqual(matchHotmart({ planId: 711459 }, "sandbox"), { kind: "plan", key: "premium_monthly" });
  assert.equal(matchHotmart({ productId: "213344" }, "sandbox"), null); // a subscription product is ambiguous
  assert.deepEqual(matchHotmart({ productId: "999001" }, "sandbox"), { kind: "service", key: "one_on_one" });
  assert.equal(matchHotmart({ offerCode: "n82b9jqz" }, "production"), null); // sandbox ids never match production
});

test("approved / complete purchase activates the subscription until the next charge", () => {
  for (const ev of ["PURCHASE_APPROVED", "PURCHASE_COMPLETE"]) {
    const plan = planEffects(withEvent(fixture("purchase"), ev), "sandbox", NOW);
    assert.equal(plan.effects.length, 1);
    const e = plan.effects[0]!;
    assert.equal(e.type, "subscription.upsert");
    if (e.type === "subscription.upsert") {
      assert.equal(e.status, "active");
      assert.equal(e.planKey, "premium_monthly");
      assert.equal(e.email, "buyer@email.com");
      assert.equal(e.subscriberCode, "12133421");
      assert.equal(e.periodEnd?.getTime(), 1736337600000);
    }
  }
});

test("refund and chargeback revoke access immediately and close sessions", () => {
  for (const ev of ["PURCHASE_REFUNDED", "PURCHASE_CHARGEBACK"]) {
    const { effects } = planEffects(withEvent(fixture("purchase"), ev), "sandbox", NOW);
    assert.deepEqual(effects.map((x) => x.type), ["subscription.update", "sessions.revoke"]);
    const u = effects[0]!;
    if (u.type === "subscription.update") assert.equal(u.status, "revoked");
  }
});

test("late payment keeps access for the grace period", () => {
  const { effects } = planEffects(withEvent(fixture("purchase"), "PURCHASE_DELAYED"), "sandbox", NOW, 5);
  const e = effects[0]!;
  assert.equal(e.type, "subscription.upsert");
  if (e.type === "subscription.upsert") {
    assert.equal(e.status, "past_due");
    assert.equal(e.graceUntil?.toISOString(), "2026-12-04T12:00:00.000Z");
  }
});

test("canceled / expired / protest / billet", () => {
  const canceled = planEffects(withEvent(fixture("purchase"), "PURCHASE_CANCELED"), "sandbox", NOW).effects[0]!;
  assert.ok(canceled.type === "subscription.update" && canceled.status === "expired" && !canceled.onlyIfStatus);
  const expired = planEffects(withEvent(fixture("purchase"), "PURCHASE_EXPIRED"), "sandbox", NOW).effects[0]!;
  assert.ok(expired.type === "subscription.update" && expired.onlyIfStatus?.join() === "past_due");
  const protest = planEffects(withEvent(fixture("purchase"), "PURCHASE_PROTEST"), "sandbox", NOW).effects;
  assert.deepEqual(protest.map((x) => x.type), ["review"]);
  const billet = planEffects(withEvent(fixture("purchase"), "PURCHASE_BILLET_PRINTED"), "sandbox", NOW);
  assert.equal(billet.effects.length, 0);
  assert.ok(billet.ignored);
});

test("subscription cancellation keeps access until the end of the paid period", () => {
  const e = planEffects(parse(fixture("subscription-cancellation")), "sandbox", NOW).effects[0]!;
  assert.ok(e.type === "subscription.update" && e.status === "canceled");
  if (e.type === "subscription.update") assert.equal(e.periodEnd?.getTime(), 1580667200000);
});

test("plan switch moves the subscription to the new plan", () => {
  const e = planEffects(parse(fixture("switch-plan")), "sandbox", NOW).effects[0]!;
  assert.ok(e.type === "subscription.update" && e.planKey === "basic_monthly" && e.subscriberCode === "AT3IV3RX");
});

test("charge date change updates the period end", () => {
  const e = planEffects(parse(fixture("update-charge-date")), "sandbox", NOW).effects[0]!;
  assert.ok(e.type === "subscription.update" && e.periodEnd?.toISOString() === "2022-09-01T12:00:00.000Z");
});

test("one-off services become orders; unknown products are stored but ignored", () => {
  const raw = fixture("purchase");
  raw.data.purchase.offer.code = "sesion11";
  const approved = planEffects(withEvent(raw, "PURCHASE_APPROVED"), "sandbox", NOW).effects[0]!;
  assert.ok(approved.type === "order.upsert" && approved.serviceKey === "one_on_one" && approved.status === "approved");
  const refunded = planEffects(withEvent(raw, "PURCHASE_REFUNDED"), "sandbox", NOW).effects[0]!;
  assert.ok(refunded.type === "order.upsert" && refunded.status === "refunded");

  const other = fixture("purchase");
  other.data.purchase.offer.code = "otro-curso";
  other.data.subscription.plan.id = 1;
  const r = planEffects(withEvent(other, "PURCHASE_APPROVED"), "sandbox", NOW);
  assert.equal(r.effects.length, 0);
  assert.match(r.ignored ?? "", /not in config/);
  assert.ok(planEffects(withEvent(fixture("purchase"), "SOMETHING_NEW"), "sandbox", NOW).ignored);
});

test("entitlements derive from all subscriptions: premium, grace, paid period, revoked", () => {
  const later = new Date("2026-12-31T00:00:00Z");
  const past = new Date("2026-11-01T00:00:00Z");
  const active = deriveEntitlements([{ planKey: "premium_monthly", status: "active", periodEnd: later, graceUntil: null }], NOW);
  assert.equal(active.get("community"), null);
  const grace = deriveEntitlements([{ planKey: "basic_monthly", status: "past_due", periodEnd: past, graceUntil: later }], NOW);
  assert.equal(grace.get("catalog")?.toISOString(), later.toISOString());
  assert.equal(grace.has("community"), false);
  const lapsed = deriveEntitlements([{ planKey: "basic_monthly", status: "past_due", periodEnd: past, graceUntil: past }], NOW);
  assert.equal(lapsed.size, 0);
  const canceled = deriveEntitlements([{ planKey: "basic_yearly", status: "canceled", periodEnd: later, graceUntil: null }], NOW);
  assert.equal(canceled.get("breathing")?.toISOString(), later.toISOString());
  assert.equal(deriveEntitlements([{ planKey: "premium_yearly", status: "revoked", periodEnd: later, graceUntil: null }], NOW).size, 0);
  // Two subscriptions: revoking premium must not remove what basic still grants.
  const both = deriveEntitlements(
    [
      { planKey: "basic_monthly", status: "active", periodEnd: later, graceUntil: null },
      { planKey: "premium_monthly", status: "revoked", periodEnd: later, graceUntil: null },
    ],
    NOW,
  );
  assert.equal(both.get("catalog"), null);
  assert.equal(both.has("community"), false);
});
