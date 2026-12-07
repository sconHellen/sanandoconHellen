import { mkdir, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { getAdmin } from "@/lib/admin/session";
import { localPath, mediaProvider } from "@/lib/media/storage";

/**
 * Development and tests only: stands in for R2's presigned PUT so the admin upload works without
 * a bucket. Refused unless the media provider is "local" and the caller is a signed-in admin.
 */
export async function PUT(req: Request) {
  if (mediaProvider() !== "local") return new Response(null, { status: 404 });
  if (!(await getAdmin())) return new Response(null, { status: 403 });
  const key = new URL(req.url).searchParams.get("key") ?? "";
  const path = key.startsWith("personalizadas/") ? localPath(key) : null;
  if (!path) return new Response(null, { status: 400 });
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, new Uint8Array(await req.arrayBuffer()));
  return new Response(null, { status: 200 });
}
