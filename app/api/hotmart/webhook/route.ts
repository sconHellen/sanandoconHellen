import { createHash } from "node:crypto";
import { after } from "next/server";
import { hotmartEnvironment } from "@/config/plans";
import { welcomeHook } from "@/lib/auth/mail-server";
import { getDb } from "@/db/client";
import { auditLog } from "@/db/schema";
import { hotmartConfigProblem } from "@/lib/hotmart/config";
import { parseHotmartEvent } from "@/lib/hotmart/events";
import { hottokMatches } from "@/lib/hotmart/hottok";
import { processStoredEvent, storeEvent } from "@/lib/hotmart/repo";
import { rateLimit } from "@/lib/rate-limit";

const MAX_BODY_BYTES = 512 * 1024;
const json = (body: unknown, status: number) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

/**
 * Hotmart postback (webhook v2.0.0).
 * 1. Verify X-HOTMART-HOTTOK (constant time) → 401 if wrong.
 * 2. Store the event once (idempotent by event id) → 200 "duplicate" if already received.
 * 3. Answer 200 immediately and process after the response; failures stay in the table as
 *    "failed" and are retried by the daily cron (/api/cron/hotmart).
 */
export async function POST(req: Request) {
  const problem = hotmartConfigProblem();
  const secret = process.env.HOTMART_WEBHOOK_HOTTOK;
  if (problem || !secret || !process.env.DATABASE_URL) {
    console.error(`[hotmart] webhook not configured: ${problem ?? (!secret ? "HOTMART_WEBHOOK_HOTTOK missing" : "DATABASE_URL missing")}`);
    return json({ error: "not_configured" }, 503);
  }

  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  const limit = await rateLimit(`hotmart:ip:${createHash("sha256").update(ip).digest("hex").slice(0, 32)}`, 600, 60);
  if (!limit.allowed) return json({ error: "rate_limited" }, 429);

  if (!hottokMatches(req.headers.get("x-hotmart-hottok"), secret)) {
    console.warn("[hotmart] webhook rejected: invalid hottok");
    try {
      await getDb().insert(auditLog).values({ action: "hotmart_webhook_rejected", metadata: { reason: "invalid_hottok" } });
    } catch {
      /* logging must never turn a 401 into a 500 */
    }
    return json({ error: "unauthorized" }, 401);
  }

  const text = await req.text();
  if (Buffer.byteLength(text) > MAX_BODY_BYTES) return json({ error: "payload_too_large" }, 413);
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return json({ error: "invalid_json" }, 400);
  }
  const parsed = parseHotmartEvent(raw);
  if (!parsed.ok) return json({ error: "invalid_event", detail: parsed.error }, 400);

  const env = hotmartEnvironment();
  const db = getDb();
  const rowId = await storeEvent(db, parsed.event, env);
  if (!rowId) return json({ status: "duplicate" }, 200);

  after(async () => {
    await processStoredEvent(db, rowId, env, new Date(), welcomeHook);
  });
  return json({ status: "received" }, 200);
}
