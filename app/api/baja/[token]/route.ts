import { getDb } from "@/db/client";
import { isOptionalEmail, setOptional } from "@/lib/email/preferences";

/**
 * One-click unsubscribe (RFC 8058): mail clients POST "List-Unsubscribe=One-Click" to the URL in
 * the List-Unsubscribe header. Answers 200 even for unknown tokens, so it reveals nothing.
 */
export async function POST(req: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const kind = new URL(req.url).searchParams.get("tipo");
  if (isOptionalEmail(kind) && process.env.DATABASE_URL) await setOptional(getDb(), token, kind, true, new Date());
  return new Response(null, { status: 200, headers: { "Cache-Control": "no-store" } });
}
