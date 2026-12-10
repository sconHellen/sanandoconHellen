import { test } from "node:test";
import assert from "node:assert/strict";
import { checkoutView, consentIdFromSck, isCheckoutItem, readChecks, sckOf, withSck } from "../../lib/checkout/consent.ts";

test("plans ask for 4 boxes and say how they renew", () => {
  const v = checkoutView("premium_yearly");
  assert.equal(v.summary, "Anual Premium · se renueva cada año");
  assert.equal(v.price, "99 USD");
  assert.deepEqual(v.checks, ["age", "health", "terms", "withdrawal"]);
  assert.equal(checkoutView("basic_monthly").summary, "Mensual · se renueva cada mes");
});

test("personalised meditations ask for 3 boxes (the data permission comes with the form)", () => {
  assert.deepEqual(checkoutView("custom_meditation").checks, ["age", "health", "terms"]);
  assert.equal(checkoutView("custom_pack").price, "65 USD");
  assert.equal(isCheckoutItem("premium_monthly"), false, "no longer sold");
  assert.equal(isCheckoutItem("custom_pack"), true);
});

test("every required box must be ticked", () => {
  const all = (k: string) => (["age", "health", "terms", "withdrawal"].includes(k) ? "on" : null);
  assert.deepEqual(readChecks("basic_yearly", all), { ok: true, checks: ["age", "health", "terms", "withdrawal"] });
  assert.deepEqual(readChecks("basic_yearly", (k) => (k === "withdrawal" ? null : all(k))), { ok: false, missing: "withdrawal" });
  assert.deepEqual(readChecks("custom_meditation", (k) => (k === "withdrawal" ? null : all(k))).ok, true);
});

test("the consent id travels to Hotmart as sck and comes back", () => {
  const id = "0f8fad5b-d9cb-469f-a165-70867728950e";
  assert.equal(sckOf(id), "c0f8fad5bd9cb469fa16570867728950e");
  assert.equal(consentIdFromSck(sckOf(id)), id);
  assert.equal(consentIdFromSck("xcod_example"), null);
  assert.equal(consentIdFromSck(undefined), null);
  assert.equal(withSck("https://pay.hotmart.com/A108721332M?off=cdkqp2yu", id), `https://pay.hotmart.com/A108721332M?off=cdkqp2yu&sck=${sckOf(id)}`);
});
