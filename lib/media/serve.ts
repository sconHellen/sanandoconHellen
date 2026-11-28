import "server-only";
import { createHash } from "node:crypto";
import { headers } from "next/headers";
import { rateLimit } from "@/lib/rate-limit";
import { canAccess, type BreathingAsset } from "./breathing-assets";
import { mediaContentType } from "./content-type";
import { deliverMedia } from "./storage";
import { getViewerAccess } from "./viewer";

const NO_STORE = { "Cache-Control": "private, no-store" };

/**
 * Shared delivery for protected audio: 404 for unknown assets, 403 when the visitor lacks
 * access, rate limit per IP, then a 302 to a 5-minute signed URL (or the bytes locally).
 */
export async function serveProtectedAsset(asset: BreathingAsset | null): Promise<Response> {
  if (!asset) return Response.json({ error: "not_found" }, { status: 404, headers: NO_STORE });

  const viewer = await getViewerAccess();
  if (!canAccess(asset, viewer)) {
    return Response.json({ error: "locked", requires: asset.requires }, { status: 403, headers: NO_STORE });
  }

  const ip = (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  const ipKey = createHash("sha256").update(ip).digest("hex").slice(0, 32);
  const limit = await rateLimit(`media:ip:${ipKey}`, 120, 600);
  if (!limit.allowed) return Response.json({ error: "rate_limited" }, { status: 429, headers: NO_STORE });

  const delivery = await deliverMedia(asset.key);
  if (!delivery) return Response.json({ error: "unavailable" }, { status: 503, headers: NO_STORE });
  if (delivery.kind === "redirect") return new Response(null, { status: 302, headers: { ...NO_STORE, Location: delivery.url } });
  return new Response(Buffer.from(delivery.body), { status: 200, headers: { ...NO_STORE, "Content-Type": mediaContentType(asset.key) } });
}
