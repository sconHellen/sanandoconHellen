import "server-only";
import { mkdir, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { senderFrom } from "./from";

export interface EmailMessage {
  to: string;
  subject: string;
  html: string;
  text: string;
  /**
   * Optional emails only: one-click unsubscribe URL. Sent as List-Unsubscribe and
   * List-Unsubscribe-Post (RFC 8058) so mail clients show their own "unsubscribe" button.
   */
  unsubscribe?: string;
}

/**
 * Sends a transactional email through Resend's REST API (no SDK: one POST).
 * Without EMAIL_API_KEY outside Vercel (development, automated tests) the message is written
 * to .outbox/ instead, so flows can be tested end to end. On Vercel a missing key is an error.
 */
export async function sendEmail(msg: EmailMessage): Promise<void> {
  const key = process.env.EMAIL_API_KEY?.trim();
  const from = senderFrom(process.env.EMAIL_FROM);
  const replyTo = process.env.EMAIL_REPLY_TO?.trim();

  if (!key) {
    if (process.env.VERCEL_ENV) throw new Error("EMAIL_API_KEY is not set");
    const dir = resolve(/* turbopackIgnore: true */ process.cwd(), process.env.EMAIL_OUTBOX_DIR ?? ".outbox");
    await mkdir(dir, { recursive: true });
    const file = join(dir, `${Date.now()}-${Math.random().toString(36).slice(2, 8)}.json`);
    await writeFile(file, JSON.stringify({ from, replyTo, ...msg, headers: unsubscribeHeaders(msg.unsubscribe) }, null, 2));
    console.info(`[email] (outbox) ${msg.subject} → ${msg.to}`);
    return;
  }

  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from,
      to: [msg.to],
      subject: msg.subject,
      html: msg.html,
      text: msg.text,
      ...(replyTo ? { reply_to: replyTo } : {}),
      ...(msg.unsubscribe ? { headers: unsubscribeHeaders(msg.unsubscribe) } : {}),
    }),
  });
  if (!res.ok) {
    const detail = (await res.text()).slice(0, 300);
    throw new Error(`Resend ${res.status}: ${detail}`);
  }
}

function unsubscribeHeaders(url: string | undefined): Record<string, string> | undefined {
  return url ? { "List-Unsubscribe": `<${url}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" } : undefined;
}
