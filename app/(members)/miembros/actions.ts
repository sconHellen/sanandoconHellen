"use server";

import { revalidatePath } from "next/cache";
import { hotmartEnvironment } from "@/config/plans";
import { getDb } from "@/db/client";
import { requireMember } from "@/lib/auth/session";
import { submitBrief, submitPremiumBrief } from "@/lib/custom-meditation/service";
import { validateAnswers } from "@/lib/custom-meditation/form";
import { briefNoticeRecipients, briefPdf } from "@/lib/custom-meditation/notice";
import { dueDate } from "@/lib/custom-meditation/validate";
import { sendEmail } from "@/lib/email/send";
import { customBriefNoticeEmail, customChangeNoticeEmail } from "@/lib/email/templates";
import { changeTextError, replyBy, submitChange } from "@/lib/custom-meditation/changes";
import { createHotmartClient, credentialsFromEnv } from "@/lib/hotmart/client";
import { cancelPlan } from "@/lib/members/cancel";
import { ruleModerator } from "@/lib/moderation";
import { rateLimit } from "@/lib/rate-limit";
import { SITE_URL } from "@/lib/site";

// Server Action: POST only, Origin checked by Next.js (CSRF); the member is re-checked here.

export interface BriefState {
  status: "idle" | "error" | "sent";
  error?: string;
  /** Question the error is about (the page moves the focus there). */
  field?: string;
  /** Crisis language: show help resources at once (brief §9). */
  crisis?: boolean;
}

export async function sendCustomBrief(_prev: BriefState, formData: FormData): Promise<BriefState> {
  const member = await requireMember();
  const limit = await rateLimit(`custom-brief:${member.userId}`, 5, 3600);
  if (!limit.allowed) return { status: "error", error: "Has intentado varias veces seguidas. Espera un momento y vuelve a enviarlo." };

  // Hellen's form (lib/custom-meditation/form.ts): every answer is checked again here.
  const parsed = validateAnswers((k) => formData.get(k), (k) => formData.getAll(k));
  if (!parsed.ok) return { status: "error", error: parsed.error, field: parsed.field };

  const nameCheck = ruleModerator.check(parsed.callName, "name");
  const textCheck = ruleModerator.check(parsed.freeText, "free_text");
  // Only links are refused: markup is harmless here (every output is escaped).
  if (nameCheck.reasons.includes("contains_link") || textCheck.reasons.includes("contains_link")) {
    return { status: "error", error: "Por seguridad, quita los enlaces o direcciones web de tus respuestas." };
  }

  const now = new Date();
  const db = getDb();
  const slot = String(formData.get("slot") ?? "");
  const input = { userId: member.userId, callName: parsed.callName, intention: parsed.summary, answers: parsed.answers, moderation: textCheck };
  const result = slot === "premium" ? await submitPremiumBrief(db, input, now) : await submitBrief(db, { ...input, orderId: slot }, now);
  if (!result.ok) {
    const error =
      result.reason === "already_sent"
        ? slot === "premium"
          ? "Ya pediste tu meditación. En Mi espacio ves desde qué fecha puedes pedir la siguiente."
          : "Ya le contaste a Hellen lo que quieres trabajar."
        : result.reason === "expired"
          ? "El año para pedir las meditaciones de tu paquete ya terminó. Escríbenos si necesitas ayuda."
          : result.reason === "waiting_payment"
          ? "Tu último pago de Premium está pendiente. Podrás pedir tu meditación cuando Hotmart lo confirme."
          : result.reason === "not_premium"
            ? "Tu plan actual no incluye meditaciones personalizadas."
            : "No encontramos tu compra. Escríbenos y lo revisamos.";
    return { status: "error", error };
  }

  // Tell the team (ADMIN_EMAILS + BRIEF_NOTICE_EMAILS) with the form attached as a PDF; never fail
  // the person's submission because of it.
  const due = dueDate(now);
  let attachment: { filename: string; content: Buffer } | undefined;
  try {
    attachment = briefPdf({
      callName: parsed.callName,
      accountEmail: member.email,
      accountName: member.name,
      sentAt: now,
      dueAt: due,
      source: slot === "premium" ? "premium" : "order",
      crisis: result.crisis,
      answers: parsed.answers,
    });
  } catch (e) {
    console.error(`[custom] form PDF failed: ${e instanceof Error ? e.message : e}`);
  }
  const notice = customBriefNoticeEmail({
    crisis: result.crisis,
    url: `${SITE_URL}/admin/personalizadas/${result.id}`,
    adminUrl: `${SITE_URL}/admin`,
    dueAt: due,
    callName: parsed.callName,
    attached: Boolean(attachment),
    answers: parsed.answers,
  });
  for (const to of briefNoticeRecipients()) {
    try {
      await sendEmail({ to, ...notice, attachments: attachment ? [attachment] : undefined });
    } catch (e) {
      console.error(`[custom] admin notice failed: ${e instanceof Error ? e.message : e}`);
    }
  }
  // No revalidatePath: the confirmation (or the help lines) must stay on screen; the card shows
  // the new state on the next visit.
  return { status: "sent", crisis: result.crisis };
}

export interface ChangeRequestState {
  status: "idle" | "error" | "sent";
  error?: string;
  /** Latest reply date promised to the person (ISO). */
  replyBy?: string;
  crisis?: boolean;
}

/** "Pedir un cambio" of a personalised meditation: saved, and emailed to the team (Reply-To: the person). */
export async function requestCustomChange(_prev: ChangeRequestState, formData: FormData): Promise<ChangeRequestState> {
  const member = await requireMember();
  if (!(await rateLimit(`custom-change:${member.userId}`, 5, 3600)).allowed) {
    return { status: "error", error: "Has intentado varias veces seguidas. Espera un momento y vuelve a enviarlo." };
  }
  const message = String(formData.get("message") ?? "").trim();
  const invalid = changeTextError(message);
  if (invalid) return { status: "error", error: invalid };
  const check = ruleModerator.check(message, "free_text");
  if (check.reasons.includes("contains_link")) return { status: "error", error: "Por seguridad, quita los enlaces o direcciones web de tu mensaje." };

  const now = new Date();
  const db = getDb();
  const customId = String(formData.get("id") ?? "");
  const result = await submitChange(db, { userId: member.userId, customId, message, moderation: check }, now);
  if (!result.ok) {
    const error =
      result.reason === "pending"
        ? "Hellen todavía no responde tu pedido anterior. Cuando lo haga, podrás enviar otro."
        : result.reason === "closed"
          ? "El plazo para pedir cambios de esta meditación ya terminó. Si necesitas ayuda, escríbenos."
          : result.reason === "invalid"
            ? "Revisa tu mensaje y vuelve a enviarlo."
            : "No encontramos esta meditación.";
    return { status: "error", error };
  }
  const by = replyBy(now);
  const notice = customChangeNoticeEmail({
    callName: result.callName,
    accountEmail: member.email,
    message,
    afterDelivery: result.afterDelivery,
    crisis: result.crisis,
    replyBy: by,
    url: `${SITE_URL}/admin/personalizadas/${customId}`,
  });
  for (const to of briefNoticeRecipients()) {
    try {
      await sendEmail({ to, ...notice, replyTo: member.email });
    } catch (e) {
      console.error(`[custom] change notice failed: ${e instanceof Error ? e.message : e}`);
    }
  }
  return { status: "sent", replyBy: by.toISOString(), crisis: result.crisis };
}

export interface CancelState {
  status: "idle" | "error" | "done";
  until?: string;
}

/** "Cancelar mi plan": cancels the renewal in Hotmart; access stays until the end of the paid period. */
export async function cancelMyPlan(_prev: CancelState, formData: FormData): Promise<CancelState> {
  const member = await requireMember();
  if (!(await rateLimit(`cancel-plan:${member.userId}`, 5, 3600)).allowed) return { status: "error" };
  const credentials = credentialsFromEnv();
  if (!credentials) return { status: "error" };
  const client = createHotmartClient({ env: hotmartEnvironment(), credentials });
  const r = await cancelPlan(getDb(), member.userId, String(formData.get("subscription") ?? ""), (codes) => client.cancelSubscriptions(codes), new Date());
  if (!r.ok) return { status: "error" };
  revalidatePath("/miembros");
  return { status: "done", until: r.until?.toISOString() };
}
