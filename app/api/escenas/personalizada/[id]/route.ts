import { getDb } from "@/db/client";
import { getAdmin } from "@/lib/admin/session";
import { getMember } from "@/lib/auth/session";
import { customById, deliveredFor, packagePart } from "@/lib/custom-meditation/service";
import { SCENE_CSP } from "@/lib/media/scenes";
import { readMedia } from "@/lib/media/storage";

const NO_STORE = { "Cache-Control": "private, no-store" };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** Scenes never change under the same key (a replacement gets a new folder). */
const cache = new Map<string, string>();

/**
 * The animated scene of a personalised meditation delivered as Hellen's package: only for its
 * owner while the payment stands, or an admin. Served isolated like the catalog scenes
 * (lib/media/scenes.ts): sandboxed with no origin, no network, framed only by this site.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID.test(id)) return new Response("Not found", { status: 404, headers: NO_STORE });
  const admin = await getAdmin();
  const member = admin ? null : await getMember();
  if (!admin && !member) return new Response("Locked", { status: 403, headers: NO_STORE });

  const found = admin
    ? await customById(getDb(), id).then((r) => (r?.brief.mediaKey ? { key: r.brief.mediaKey, player: r.brief.player } : null))
    : await deliveredFor(getDb(), member!.userId, id);
  if (!found?.player) return new Response("Not found", { status: 404, headers: NO_STORE });

  const key = packagePart(found.key, "scene");
  let html = cache.get(key);
  if (!html) {
    const body = await readMedia(key);
    if (!body) return new Response("Not found", { status: 404, headers: NO_STORE });
    html = body.toString("utf8");
    if (cache.size > 200) cache.clear();
    cache.set(key, html);
  }
  return new Response(html, {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Content-Security-Policy": SCENE_CSP,
      "X-Frame-Options": "SAMEORIGIN",
      "Cache-Control": "private, no-store",
    },
  });
}
