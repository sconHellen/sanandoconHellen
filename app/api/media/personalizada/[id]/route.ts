import { createHash } from "node:crypto";
import { getDb } from "@/db/client";
import { getAdmin } from "@/lib/admin/session";
import { getMember } from "@/lib/auth/session";
import { customById, deliveredKeyFor } from "@/lib/custom-meditation/service";
import { mediaContentType } from "@/lib/media/content-type";
import { deliverMedia } from "@/lib/media/storage";
import { rateLimit } from "@/lib/rate-limit";

const NO_STORE = { "Cache-Control": "private, no-store" };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** A delivered personalised meditation: its owner (signed in on their device) or an admin; 5-minute URL. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID.test(id)) return Response.json({ error: "not_found" }, { status: 404, headers: NO_STORE });
  const admin = await getAdmin();
  const member = admin ? null : await getMember();
  if (!admin && !member) return Response.json({ error: "locked" }, { status: 403, headers: NO_STORE });

  const key = admin ? ((await customById(getDb(), id))?.brief.mediaKey ?? null) : await deliveredKeyFor(getDb(), member!.userId, id);
  if (!key) return Response.json({ error: "not_found" }, { status: 404, headers: NO_STORE });

  const who = admin ? admin.userId : member!.userId;
  const limit = await rateLimit(`media:custom:${createHash("sha256").update(who).digest("hex").slice(0, 32)}`, 60, 600);
  if (!limit.allowed) return Response.json({ error: "rate_limited" }, { status: 429, headers: NO_STORE });

  const delivery = await deliverMedia(key);
  if (!delivery) return Response.json({ error: "unavailable" }, { status: 503, headers: NO_STORE });
  if (delivery.kind === "redirect") return new Response(null, { status: 302, headers: { ...NO_STORE, Location: delivery.url } });
  return new Response(Buffer.from(delivery.body), { status: 200, headers: { ...NO_STORE, "Content-Type": mediaContentType(key) } });
}
