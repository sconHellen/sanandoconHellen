/**
 * Hotmart API client (OAuth client credentials). Verified against developers.hotmart.com
 * (2026-11-29): token at api-sec-vlc.hotmart.com, same token flow for sandbox credentials,
 * API base developers.hotmart.com (production) or sandbox.hotmart.com (sandbox), 500 calls/min.
 * The access token is cached until shortly before it expires and refreshed once on a 401.
 */
import type { HotmartEnvironment } from "../../config/plans.ts";

export const TOKEN_URL = "https://api-sec-vlc.hotmart.com/security/oauth/token";
export const API_BASE: Record<HotmartEnvironment, string> = {
  production: "https://developers.hotmart.com",
  sandbox: "https://sandbox.hotmart.com",
};

export interface HotmartCredentials {
  clientId: string;
  clientSecret: string;
  /** The "Basic" token shown by Hotmart (with or without the "Basic " prefix). */
  basic: string;
}

export function credentialsFromEnv(env: Record<string, string | undefined> = process.env): HotmartCredentials | null {
  const clientId = env.HOTMART_CLIENT_ID?.trim();
  const clientSecret = env.HOTMART_CLIENT_SECRET?.trim();
  const basic = env.HOTMART_BASIC_TOKEN?.trim();
  return clientId && clientSecret && basic ? { clientId, clientSecret, basic } : null;
}

export class HotmartApiError extends Error {
  readonly status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export interface HotmartSubscriptionItem {
  subscriber_code: string;
  subscription_id?: number;
  status: string;
  date_next_charge?: number;
  plan?: { id?: number; name?: string; recurrency_period?: number };
  product?: { id?: number; name?: string };
  subscriber?: { name?: string; email?: string };
  transaction?: string;
}

export interface CancelResult {
  cancelled: { code: string; nextCharge: Date | null }[];
  failed: { code: string; error: string }[];
}

/** "2020-08-24 12:00:00" as returned by the cancel endpoint (no zone given: read as UTC). */
export function parseHotmartDate(v: string | undefined): Date | null {
  if (!v) return null;
  const d = new Date(`${v.replace(" ", "T")}Z`);
  return Number.isNaN(d.getTime()) ? null : d;
}

export function createHotmartClient(opts: {
  env: HotmartEnvironment;
  credentials: HotmartCredentials;
  fetchImpl?: typeof fetch;
  now?: () => number;
  sleep?: (ms: number) => Promise<void>;
}) {
  const doFetch = opts.fetchImpl ?? fetch;
  const now = opts.now ?? Date.now;
  const sleep = opts.sleep ?? ((ms: number) => new Promise((r) => setTimeout(r, ms)));
  let cached: { token: string; expiresAt: number } | null = null;

  async function token(): Promise<string> {
    if (cached && cached.expiresAt > now()) return cached.token;
    const { clientId, clientSecret, basic } = opts.credentials;
    const url = `${TOKEN_URL}?grant_type=client_credentials&client_id=${encodeURIComponent(clientId)}&client_secret=${encodeURIComponent(clientSecret)}`;
    const res = await doFetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Basic ${basic.replace(/^Basic\s+/i, "")}` },
    });
    if (!res.ok) throw new HotmartApiError(`token request failed (${res.status})`, res.status);
    const body = (await res.json()) as { access_token?: string; expires_in?: number };
    if (!body.access_token) throw new HotmartApiError("token response without access_token", res.status);
    // Refresh 5 minutes early (expires_in is ~48 h).
    cached = { token: body.access_token, expiresAt: now() + Math.max(60, (body.expires_in ?? 3600) - 300) * 1000 };
    return cached.token;
  }

  async function get<T>(path: string, query: Record<string, string | number | string[] | undefined>): Promise<T> {
    const params = new URLSearchParams();
    for (const [k, v] of Object.entries(query)) {
      if (v === undefined) continue;
      for (const item of Array.isArray(v) ? v : [v]) params.append(k, String(item));
    }
    const url = `${API_BASE[opts.env]}${path}?${params}`;
    for (let attempt = 0; attempt < 3; attempt++) {
      const res = await doFetch(url, { headers: { "Content-Type": "application/json", Authorization: `Bearer ${await token()}` } });
      if (res.status === 401 && attempt === 0) {
        cached = null; // token revoked or expired early: get a fresh one and retry once
        continue;
      }
      if (res.status === 429 && attempt < 2) {
        const reset = Number(res.headers.get("RateLimit-Reset")) || 10;
        await sleep(Math.min(60, reset) * 1000);
        continue;
      }
      if (!res.ok) throw new HotmartApiError(`GET ${path} failed (${res.status})`, res.status);
      return (await res.json()) as T;
    }
    throw new HotmartApiError(`GET ${path} failed after retries`, 0);
  }

  /** All subscriptions of a product (every status, since 2020), following page tokens. */
  async function listSubscriptions(productId: string): Promise<HotmartSubscriptionItem[]> {
    const items: HotmartSubscriptionItem[] = [];
    let pageToken: string | undefined;
    for (let page = 0; page < 200; page++) {
      const body = await get<{ items?: HotmartSubscriptionItem[]; page_info?: { next_page_token?: string } }>("/payments/api/v1/subscriptions", {
        product_id: productId,
        max_results: 500,
        accession_date: Date.UTC(2020, 0, 1), // the API defaults to the last 30 days
        page_token: pageToken,
      });
      items.push(...(body.items ?? []));
      pageToken = body.page_info?.next_page_token;
      if (!pageToken) break;
    }
    return items;
  }

  /**
   * Cancels subscriptions (verified 2026-12-10, v1/subscription/cancel-subscriptions):
   * POST /payments/api/v1/subscriptions/cancel {subscriber_code: [...], send_mail}. Hotmart stops
   * the charges and sends SUBSCRIPTION_CANCELLATION to the webhook. Answers which codes were
   * cancelled and which were not (e.g. SUBSCRIPTION_ALREADY_CANCELED_OR_OVERDUE).
   */
  async function cancelSubscriptions(codes: string[], sendMail = true): Promise<CancelResult> {
    const path = "/payments/api/v1/subscriptions/cancel";
    for (let attempt = 0; attempt < 2; attempt++) {
      const res = await doFetch(`${API_BASE[opts.env]}${path}`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${await token()}` },
        body: JSON.stringify({ subscriber_code: codes, send_mail: sendMail }),
      });
      if (res.status === 401 && attempt === 0) {
        cached = null;
        continue;
      }
      if (!res.ok) throw new HotmartApiError(`POST ${path} failed (${res.status})`, res.status);
      const body = (await res.json()) as {
        success_subscriptions?: { subscriber_code?: string; date_next_charge?: string }[];
        fail_subscriptions?: { subscriber_code?: string; error?: string }[];
      };
      return {
        cancelled: (body.success_subscriptions ?? []).map((s) => ({ code: s.subscriber_code ?? "", nextCharge: parseHotmartDate(s.date_next_charge) })),
        failed: (body.fail_subscriptions ?? []).map((s) => ({ code: s.subscriber_code ?? "", error: s.error ?? "UNKNOWN" })),
      };
    }
    throw new HotmartApiError(`POST ${path} failed after retries`, 0);
  }

  return { token, get, listSubscriptions, cancelSubscriptions };
}

export type HotmartClient = ReturnType<typeof createHotmartClient>;
