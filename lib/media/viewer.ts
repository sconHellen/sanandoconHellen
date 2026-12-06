import "server-only";
import { cookies } from "next/headers";
import { getMember } from "@/lib/auth/session";
import type { ViewerAccess } from "./breathing-assets";

export const GIFT_COOKIE = "sch_gift";

/**
 * What the current visitor may hear. Since the redesign of 2026-12-06 the free samples (one per
 * space, content/spaces.ts) are open to everyone, without email: `gift` is always true and now
 * means "free samples". Paid content needs a valid session on the account's active device,
 * accepted legal documents and a plan that includes it.
 */
export async function getViewerAccess(): Promise<ViewerAccess> {
  const jar = await cookies();
  const member = await getMember().catch((e) => {
    console.error(`[access] session check failed: ${e instanceof Error ? e.message : e}`);
    return null;
  });
  const paid = Boolean(member && !member.pendingLegal.length && (member.entitlements.has("catalog") || member.entitlements.has("breathing")));
  void jar; // the gift cookie (email form, hidden) no longer changes what is open
  return { gift: true, breathing: paid };
}
