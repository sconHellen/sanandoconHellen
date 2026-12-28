import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { MEDITATIONS } from "@/content/meditations";
import { freeAccess } from "@/lib/catalog/server";
import { canAccess } from "@/lib/media/breathing-assets";
import { SCENE_CSP, sceneRequirement } from "@/lib/media/scenes";
import { getViewerAccess } from "@/lib/media/viewer";

const IDS = Object.keys(MEDITATIONS);
const NO_STORE = { "Cache-Control": "private, no-store" };
const cache = new Map<string, string>();

/** A meditation's animated scene (see lib/media/scenes.ts for how it is isolated). */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const requires = sceneRequirement(id, IDS, (await freeAccess()).free);
  if (!requires) return new Response("Not found", { status: 404, headers: NO_STORE });
  if (!canAccess({ key: id, requires }, await getViewerAccess())) return new Response("Locked", { status: 403, headers: NO_STORE });

  let html = cache.get(id);
  if (!html) {
    try {
      html = await readFile(join(process.cwd(), "content", "escenas", `${id}.html`), "utf8");
    } catch {
      return new Response("Not found", { status: 404, headers: NO_STORE });
    }
    cache.set(id, html);
  }
  return new Response(html, {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Content-Security-Policy": SCENE_CSP,
      "X-Frame-Options": "SAMEORIGIN",
      "Cache-Control": "private, max-age=3600",
    },
  });
}
