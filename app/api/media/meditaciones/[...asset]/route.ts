import { resolveMeditationAsset } from "@/lib/media/meditation-assets";
import { meditationMedia } from "@/lib/media/meditation-index";
import { serveProtectedAsset } from "@/lib/media/serve";

/** Meditation audio: voices and background sounds (access-checked, 5-minute signed URLs). */
export async function GET(_req: Request, { params }: { params: Promise<{ asset: string[] }> }) {
  return serveProtectedAsset(resolveMeditationAsset((await params).asset, await meditationMedia()));
}
