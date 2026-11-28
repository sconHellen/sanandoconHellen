import { resolveBreathingAsset } from "@/lib/media/breathing-assets";
import { serveProtectedAsset } from "@/lib/media/serve";

/** Breathing-player audio (access-checked, 5-minute signed URLs). */
export async function GET(_req: Request, { params }: { params: Promise<{ asset: string[] }> }) {
  return serveProtectedAsset(resolveBreathingAsset((await params).asset));
}
