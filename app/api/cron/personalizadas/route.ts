import { getDb } from "@/db/client";
import { sendCustomFormReminders, sendCustomMonthOpen } from "@/lib/auth/mailer";
import { sendEmail } from "@/lib/email/send";
import { eraseOldAnswers } from "@/lib/custom-meditation/service";
import { hottokMatches } from "@/lib/hotmart/hottok";
import { SITE_URL } from "@/lib/site";

/**
 * Daily (Vercel Cron, see vercel.json): emails Premium members whose personalised meditation
 * of the month just opened, once per monthly cycle, and reminds buyers who have not sent their
 * form yet (once per order), and erases the answers of meditations delivered 6 months ago. "Authorization: Bearer <CRON_SECRET>".
 */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  const auth = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (!secret || !hottokMatches(auth, secret)) return Response.json({ error: "unauthorized" }, { status: 401 });
  if (!process.env.DATABASE_URL) return Response.json({ error: "not_configured" }, { status: 503 });
  const db = getDb();
  const now = new Date();
  const report = { monthOpen: await sendCustomMonthOpen(db, sendEmail, SITE_URL, now), formReminders: await sendCustomFormReminders(db, sendEmail, SITE_URL, now), answersErased: await eraseOldAnswers(db, now) };
  console.info(`[custom] emails: ${JSON.stringify(report)}`);
  return Response.json(report, { headers: { "Cache-Control": "no-store" } });
}
