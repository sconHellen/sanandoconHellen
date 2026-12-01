import { saveProgress } from "@/lib/members/catalog";
import { syncedDb } from "@/lib/members/server";
import { getMember } from "@/lib/auth/session";
import { rateLimit } from "@/lib/rate-limit";

const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

/** The player reports where the person is (every ~15 s, on pause and at the end). */
export async function POST(req: Request) {
  const origin = req.headers.get("origin");
  if (!origin || new URL(origin).host !== req.headers.get("host")) return json({ error: "forbidden" }, 403);
  const member = await getMember();
  if (!member || member.pendingLegal.length) return json({ error: "unauthorized" }, 401);
  if (!(await rateLimit(`progress:user:${member.userId}`, 120, 600)).allowed) return json({ error: "rate_limited" }, 429);

  let body: { meditation?: unknown; position?: unknown; completed?: unknown };
  try {
    body = await req.json();
  } catch {
    return json({ error: "invalid_json" }, 400);
  }
  const id = typeof body.meditation === "string" && /^[a-z0-9-]{1,40}$/.test(body.meditation) ? body.meditation : null;
  const position = typeof body.position === "number" && Number.isFinite(body.position) && body.position >= 0 && body.position < 86400 ? body.position : null;
  if (!id || position === null) return json({ error: "invalid" }, 400);
  const ok = await saveProgress(await syncedDb(), member.userId, id, position, body.completed === true, new Date());
  return ok ? json({ status: "ok" }) : json({ error: "not_found" }, 404);
}
