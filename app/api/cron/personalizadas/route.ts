import { getDb } from "@/db/client";
import { sendCustomMonthOpen } from "@/lib/auth/mailer";
import { sendEmail } from "@/lib/email/send";
import { hottokMatches } from "@/lib/hotmart/hottok";
import { SITE_URL } from "@/lib/site";

/**
 * Daily (Vercel Cron, see vercel.json): emails Premium members whose personalised meditation
 * of the month just opened, once per monthly cycle. "Authorization: Bearer <CRON_SECRET>".
 */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  const auth = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (!secret || !hottokMatches(auth, secret)) return Response.json({ error: "unauthorized" }, { status: 401 });
  if (!process.env.DATABASE_URL) return Response.json({ error: "not_configured" }, { status: 503 });
  const report = await sendCustomMonthOpen(getDb(), sendEmail, SITE_URL, new Date());
  console.info(`[custom] month-open emails: ${JSON.stringify(report)}`);
  return Response.json(report, { headers: { "Cache-Control": "no-store" } });
}
