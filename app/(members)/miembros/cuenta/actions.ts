"use server";

import { revalidatePath } from "next/cache";
import { ACCESS } from "@/config/access";
import { getDb } from "@/db/client";
import { confirmEmailChange, startEmailChange } from "@/lib/account/email-change";
import { requireMember } from "@/lib/auth/session";
import { sendEmail } from "@/lib/email/send";
import { emailChangeCodeEmail, emailChangedNoticeEmail } from "@/lib/email/templates";
import { rateLimit } from "@/lib/rate-limit";
import { SITE_URL } from "@/lib/site";

// Server Actions: POST only, Origin checked by Next.js (CSRF); the member is re-checked here.

export interface EmailChangeState {
  /** "code": the code was sent to `email`, the form asks for it; "done": the account uses it. */
  status: "idle" | "error" | "code" | "done";
  email?: string;
  error?: string;
}

/** "Cambiar mi correo", step 1: a code to the new address. */
export async function requestEmailChange(_prev: EmailChangeState, formData: FormData): Promise<EmailChangeState> {
  const member = await requireMember();
  if (!(await rateLimit(`email-change:${member.userId}`, 5, 3600)).allowed) {
    return { status: "error", error: "Pediste varios códigos seguidos. Espera un rato y vuelve a intentarlo." };
  }
  const r = await startEmailChange(getDb(), member.userId, String(formData.get("email") ?? ""), new Date());
  if (!r.ok) {
    const error = {
      invalid: "Escribe un correo válido.",
      same: "Ese ya es el correo de tu cuenta.",
      taken: "Ese correo ya pertenece a otra cuenta. Si también es tuyo, escríbenos y lo revisamos contigo.",
    }[r.reason];
    return { status: "error", error };
  }
  try {
    await sendEmail({ to: r.newEmail, ...emailChangeCodeEmail({ name: member.name, code: r.code, minutes: ACCESS.emailChangeMinutes }) });
  } catch (e) {
    console.error(`[account] email change code failed: ${e instanceof Error ? e.message : e}`);
    return { status: "error", error: "No pudimos enviar el código. Inténtalo de nuevo en un momento." };
  }
  return { status: "code", email: r.newEmail };
}

/** Step 2: the code moves the account; the old address gets a notice with «No fui yo». */
export async function confirmEmailChangeCode(prev: EmailChangeState, formData: FormData): Promise<EmailChangeState> {
  const member = await requireMember();
  if (!(await rateLimit(`email-change-code:${member.userId}`, 15, 3600)).allowed) {
    return { ...prev, status: "code", error: "Demasiados intentos seguidos. Espera un rato." };
  }
  const now = new Date();
  const r = await confirmEmailChange(getDb(), member.userId, String(formData.get("code") ?? ""), now);
  if (!r.ok) {
    if (r.reason === "wrong") return { ...prev, status: "code", error: "Ese código no es correcto. Revísalo e inténtalo de nuevo." };
    const error = {
      none: "Ese código ya venció. Pide uno nuevo.",
      blocked: "Escribiste varios códigos equivocados. Pide uno nuevo.",
      taken: "Ese correo ya pertenece a otra cuenta.",
    }[r.reason];
    return { status: "error", error };
  }
  try {
    const revertUrl = `${SITE_URL}/acceso/recuperar-correo?token=${encodeURIComponent(r.revertToken)}`;
    await sendEmail({ to: r.oldEmail, ...emailChangedNoticeEmail({ name: member.name, newEmail: r.newEmail, when: now, revertUrl, days: ACCESS.emailChangeRevertDays }) });
  } catch (e) {
    // The change is done; the notice failing must not undo it (it is in the history).
    console.error(`[account] email change notice failed: ${e instanceof Error ? e.message : e}`);
  }
  revalidatePath("/miembros", "layout");
  return { status: "done", email: r.newEmail };
}
