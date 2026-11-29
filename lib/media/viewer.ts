import "server-only";
import { cookies } from "next/headers";
import { getMember } from "@/lib/auth/session";
import type { ViewerAccess } from "./breathing-assets";

export const GIFT_COOKIE = "sch_gift";

/**
 * What the current visitor may hear. The gift cookie only unlocks free content (it is not a
 * security boundary). Paid content needs a valid session on the account's active device,
 * accepted legal documents and a plan that includes it.
 */
export async function getViewerAccess(): Promise<ViewerAccess> {
  const jar = await cookies();
  const member = await getMember().catch((e) => {
    console.error(`[access] session check failed: ${e instanceof Error ? e.message : e}`);
    return null;
  });
  const paid = Boolean(member && !member.pendingLegal.length && (member.entitlements.has("catalog") || member.entitlements.has("breathing")));
  return { gift: jar.get(GIFT_COOKIE)?.value === "1" || Boolean(member), breathing: paid };
}
