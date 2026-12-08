"use server";

import { getDb } from "@/db/client";
import { adminEmails } from "@/lib/admin/auth";
import { requireMember } from "@/lib/auth/session";
import { submitBrief, submitPremiumBrief } from "@/lib/custom-meditation/service";
import { validateBrief, dueDate } from "@/lib/custom-meditation/validate";
import { sendEmail } from "@/lib/email/send";
import { customBriefNoticeEmail } from "@/lib/email/templates";
import { ruleModerator } from "@/lib/moderation";
import { rateLimit } from "@/lib/rate-limit";
import { SITE_URL } from "@/lib/site";

// Server Action: POST only, Origin checked by Next.js (CSRF); the member is re-checked here.

export interface BriefState {
  status: "idle" | "error" | "sent";
  error?: string;
  /** Crisis language: show help resources at once (brief §9). */
  crisis?: boolean;
}

export async function sendCustomBrief(_prev: BriefState, formData: FormData): Promise<BriefState> {
  const member = await requireMember();
  const limit = await rateLimit(`custom-brief:${member.userId}`, 5, 3600);
  if (!limit.allowed) return { status: "error", error: "Has intentado varias veces seguidas. Espera un momento y vuelve a enviarlo." };

  const parsed = validateBrief({ callName: formData.get("callName"), intention: formData.get("intention") });
  if (!parsed.ok) return { status: "error", error: parsed.error };

  const nameCheck = ruleModerator.check(parsed.value.callName, "name");
  const textCheck = ruleModerator.check(parsed.value.intention, "free_text");
  // Only links are refused: markup is harmless here (every output is escaped).
  if (nameCheck.reasons.includes("contains_link") || textCheck.reasons.includes("contains_link")) {
    return { status: "error", error: "Por seguridad, quita los enlaces o direcciones web del texto." };
  }

  const now = new Date();
  const db = getDb();
  const slot = String(formData.get("slot") ?? "");
  const input = { userId: member.userId, ...parsed.value, moderation: textCheck };
  const result = slot === "premium" ? await submitPremiumBrief(db, input, now) : await submitBrief(db, { ...input, orderId: slot }, now);
  if (!result.ok) {
    const error =
      result.reason === "already_sent"
        ? slot === "premium"
          ? "Ya pediste la meditación de este mes. La próxima se abre con tu siguiente mes de Premium."
          : "Ya le contaste a Hellen lo que quieres trabajar."
        : result.reason === "waiting_payment"
          ? "Tu último pago de Premium está pendiente. La meditación del mes se abre cuando Hotmart lo confirme."
          : result.reason === "not_premium"
            ? "Tu plan actual no incluye meditaciones personalizadas."
            : "No encontramos tu compra. Escríbenos y lo revisamos.";
    return { status: "error", error };
  }

  // Tell Hellen (and Keyron) a brief arrived; never fail the person's submission because of it.
  try {
    for (const to of adminEmails()) {
      await sendEmail({ to, ...customBriefNoticeEmail({ crisis: result.crisis, url: `${SITE_URL}/admin/personalizadas/${result.id}`, dueAt: dueDate(now) }) });
    }
  } catch (e) {
    console.error(`[custom] admin notice failed: ${e instanceof Error ? e.message : e}`);
  }
  // No revalidatePath: the confirmation (or the help lines) must stay on screen; the card shows
  // the new state on the next visit.
  return { status: "sent", crisis: result.crisis };
}
