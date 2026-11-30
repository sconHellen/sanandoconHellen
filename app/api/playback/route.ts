import { getDb } from "@/db/client";
import { heartbeatPlayback, startPlayback, stopPlayback } from "@/lib/auth/service";
import { getMember } from "@/lib/auth/session";
import { rateLimit } from "@/lib/rate-limit";

const NO_STORE = { "Cache-Control": "no-store" };
const json = (body: unknown, status = 200) => Response.json(body, { status, headers: NO_STORE });

/**
 * One active playback per account (brief §8.1.6). The player calls "start" when it begins,
 * "heartbeat" every 30 s and "stop" when it ends. A newer start on any device takes over:
 * the older player gets "stop" at its next heartbeat and pauses.
 */
export async function POST(req: Request) {
  // Same-origin only (fetch from our pages); blocks cross-site form/JSON posts.
  const origin = req.headers.get("origin");
  if (!origin || new URL(origin).host !== req.headers.get("host")) return json({ error: "forbidden" }, 403);

  const member = await getMember();
  if (!member || member.pendingLegal.length) return json({ error: "unauthorized" }, 401);

  const limit = await rateLimit(`playback:user:${member.userId}`, 60, 600);
  if (!limit.allowed) return json({ error: "rate_limited" }, 429);

  let body: { action?: unknown; playbackId?: unknown };
  try {
    body = await req.json();
  } catch {
    return json({ error: "invalid_json" }, 400);
  }
  const playbackId = typeof body.playbackId === "string" && /^[A-Za-z0-9_-]{8,64}$/.test(body.playbackId) ? body.playbackId : null;
  if (!playbackId) return json({ error: "invalid_playback_id" }, 400);

  const db = getDb();
  const now = new Date();
  switch (body.action) {
    case "start":
      await startPlayback(db, member.userId, member.sessionId, playbackId, now);
      return json({ status: "ok" });
    case "heartbeat":
      return json({ status: await heartbeatPlayback(db, member.userId, playbackId, now) });
    case "stop":
      await stopPlayback(db, member.userId, playbackId);
      return json({ status: "ok" });
    default:
      return json({ error: "invalid_action" }, 400);
  }
}
