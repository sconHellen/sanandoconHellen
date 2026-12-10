import { test } from "node:test";
import assert from "node:assert/strict";
import { PLANS } from "../../config/plans.ts";
import { API_BASE, TOKEN_URL, createHotmartClient } from "../../lib/hotmart/client.ts";
import { epochToDate, mapHotmartStatus, planReconciliation } from "../../lib/hotmart/reconcile.ts";

type Call = { url: string; init?: RequestInit };
function fakeFetch(responses: ((call: Call) => Response)[]) {
  const calls: Call[] = [];
  const impl = (async (url: string | URL, init?: RequestInit) => {
    const call = { url: String(url), init };
    calls.push(call);
    const next = responses.shift();
    if (!next) throw new Error(`unexpected call ${call.url}`);
    return next(call);
  }) as typeof fetch;
  return { impl, calls };
}
const ok = (body: unknown, headers: Record<string, string> = {}) => () => new Response(JSON.stringify(body), { status: 200, headers });
const status = (code: number, headers: Record<string, string> = {}) => () => new Response("{}", { status: code, headers });
const creds = { clientId: "id", clientSecret: "sec ret", basic: "Basic QkFTSUM=" };

test("token: Basic header without double prefix, cached until it expires", async () => {
  let t = 1_000_000;
  const f = fakeFetch([ok({ access_token: "T1", expires_in: 172799 }), ok({ items: [] }), ok({ items: [] })]);
  const c = createHotmartClient({ env: "sandbox", credentials: creds, fetchImpl: f.impl, now: () => t });
  await c.get("/payments/api/v1/subscriptions", {});
  t += 60_000;
  await c.get("/payments/api/v1/subscriptions", {});
  assert.equal(f.calls.length, 3); // one token, two API calls
  assert.ok(f.calls[0]!.url.startsWith(`${TOKEN_URL}?grant_type=client_credentials&client_id=id&client_secret=sec%20ret`));
  assert.equal((f.calls[0]!.init!.headers as Record<string, string>).Authorization, "Basic QkFTSUM=");
  assert.ok(f.calls[1]!.url.startsWith(`${API_BASE.sandbox}/payments/api/v1/subscriptions`));
  assert.equal((f.calls[1]!.init!.headers as Record<string, string>).Authorization, "Bearer T1");
});

test("a 401 refreshes the token once and retries", async () => {
  const f = fakeFetch([ok({ access_token: "OLD", expires_in: 1000 }), status(401), ok({ access_token: "NEW", expires_in: 1000 }), ok({ items: [1] })]);
  const c = createHotmartClient({ env: "production", credentials: creds, fetchImpl: f.impl });
  const body = await c.get<{ items: number[] }>("/x", {});
  assert.deepEqual(body.items, [1]);
  assert.equal((f.calls[3]!.init!.headers as Record<string, string>).Authorization, "Bearer NEW");
  assert.ok(f.calls[1]!.url.startsWith(API_BASE.production));
});

test("a 429 waits for RateLimit-Reset and retries", async () => {
  const waits: number[] = [];
  const f = fakeFetch([ok({ access_token: "T", expires_in: 1000 }), status(429, { "RateLimit-Reset": "3" }), ok({ items: [] })]);
  const c = createHotmartClient({ env: "sandbox", credentials: creds, fetchImpl: f.impl, sleep: async (ms) => void waits.push(ms) });
  await c.get("/x", {});
  assert.deepEqual(waits, [3000]);
});

test("listSubscriptions follows page tokens and asks for every subscription since 2020", async () => {
  const f = fakeFetch([
    ok({ access_token: "T", expires_in: 1000 }),
    ok({ items: [{ subscriber_code: "A", status: "ACTIVE" }], page_info: { next_page_token: "p2" } }),
    ok({ items: [{ subscriber_code: "B", status: "ACTIVE" }], page_info: {} }),
  ]);
  const c = createHotmartClient({ env: "sandbox", credentials: creds, fetchImpl: f.impl });
  const items = await c.listSubscriptions("123");
  assert.deepEqual(items.map((i) => i.subscriber_code), ["A", "B"]);
  const first = new URL(f.calls[1]!.url);
  assert.equal(first.searchParams.get("product_id"), "123");
  assert.equal(first.searchParams.get("accession_date"), String(Date.UTC(2020, 0, 1)));
  assert.equal(new URL(f.calls[2]!.url).searchParams.get("page_token"), "p2");
});

test("token failure is reported, not swallowed", async () => {
  const f = fakeFetch([status(401)]);
  const c = createHotmartClient({ env: "sandbox", credentials: creds, fetchImpl: f.impl });
  await assert.rejects(c.get("/x", {}), /token request failed \(401\)/);
});

PLANS.basic_monthly.hotmart.sandbox = { productId: "P1", planId: "100", offerCode: "", checkoutUrl: "" };
PLANS.premium_monthly.hotmart.sandbox = { productId: "P1", planId: "200", offerCode: "", checkoutUrl: "" };
const NOW = new Date("2026-11-29T00:00:00Z");
const future = Date.UTC(2026, 11, 20);

test("status mapping and epoch units", () => {
  assert.equal(mapHotmartStatus("ACTIVE"), "active");
  assert.equal(mapHotmartStatus("OVERDUE"), "past_due");
  assert.equal(mapHotmartStatus("CANCELLED_BY_CUSTOMER"), "canceled");
  assert.equal(mapHotmartStatus("INACTIVE"), "expired");
  assert.equal(mapHotmartStatus("STARTED"), null);
  assert.equal(epochToDate(1580558059)?.toISOString(), "2020-02-01T11:54:19.000Z"); // seconds
  assert.equal(epochToDate(1580558059000)?.toISOString(), "2020-02-01T11:54:19.000Z"); // milliseconds
});

test("reconciliation creates missing active subscriptions and fixes stale ones", () => {
  const remote = [
    { subscriber_code: "NEW", status: "ACTIVE", date_next_charge: future, plan: { id: 200 }, subscriber: { email: "Ana@Correo.com", name: "Ana" } },
    { subscriber_code: "STALE", status: "CANCELLED_BY_CUSTOMER", date_next_charge: future, plan: { id: 100 } },
    { subscriber_code: "SAME", status: "ACTIVE", date_next_charge: future, plan: { id: 100 } },
    { subscriber_code: "GONE", status: "INACTIVE", plan: { id: 100 }, subscriber: { email: "x@y.com" } },
    { subscriber_code: "OTHER", status: "ACTIVE", plan: { id: 999 }, subscriber: { email: "o@y.com" } },
    { subscriber_code: "REFUNDED", status: "ACTIVE", plan: { id: 100 } },
  ];
  const local = [
    { hotmartSubscriberCode: "STALE", status: "active", planKey: "basic_monthly", currentPeriodEnd: new Date(future) },
    { hotmartSubscriberCode: "SAME", status: "active", planKey: "basic_monthly", currentPeriodEnd: new Date(future) },
    { hotmartSubscriberCode: "REFUNDED", status: "revoked", planKey: "basic_monthly", currentPeriodEnd: null },
  ];
  const plan = planReconciliation(remote, local, "sandbox", NOW);
  assert.deepEqual([plan.created, plan.updated, plan.unchanged, plan.skipped], [1, 1, 2, 2]);
  const created = plan.effects.find((e) => e.type === "subscription.upsert");
  assert.ok(created && created.type === "subscription.upsert" && created.email === "ana@correo.com" && created.planKey === "premium_monthly");
  const updated = plan.effects.find((e) => e.type === "subscription.update");
  assert.ok(updated && updated.type === "subscription.update" && updated.subscriberCode === "STALE" && updated.status === "canceled");
});

test("cancelSubscriptions: POST to the documented path; cancelled and failed codes are told apart", async () => {
  const f = fakeFetch([
    ok({ access_token: "tok", expires_in: 172800 }),
    ok({
      success_subscriptions: [{ status: "INACTIVE", subscriber_code: "9W2LNSG2", date_next_charge: "2026-12-24 12:00:00" }],
      fail_subscriptions: [{ status: "INACTIVE", error: "SUBSCRIPTION_ALREADY_CANCELED_OR_OVERDUE", subscriber_code: "RGT90XMB" }],
    }),
  ]);
  const c = createHotmartClient({ env: "sandbox", credentials: creds, fetchImpl: f.impl });
  const r = await c.cancelSubscriptions(["9W2LNSG2", "RGT90XMB"]);
  const call = f.calls[1]!;
  assert.equal(call.url, `${API_BASE.sandbox}/payments/api/v1/subscriptions/cancel`);
  assert.equal(call.init?.method, "POST");
  assert.deepEqual(JSON.parse(String(call.init?.body)), { subscriber_code: ["9W2LNSG2", "RGT90XMB"], send_mail: true });
  assert.deepEqual(r.cancelled, [{ code: "9W2LNSG2", nextCharge: new Date("2026-12-24T12:00:00Z") }]);
  assert.deepEqual(r.failed, [{ code: "RGT90XMB", error: "SUBSCRIPTION_ALREADY_CANCELED_OR_OVERDUE" }]);
});

test("cancelSubscriptions: an HTTP error is reported, not swallowed", async () => {
  const f = fakeFetch([ok({ access_token: "tok", expires_in: 172800 }), status(500)]);
  const c = createHotmartClient({ env: "sandbox", credentials: creds, fetchImpl: f.impl });
  await assert.rejects(c.cancelSubscriptions(["X"]), /failed \(500\)/);
});
