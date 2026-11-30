import { hotmartEnvironment } from "@/config/plans";
import { welcomeHook } from "@/lib/auth/mail-server";
import { getDb } from "@/db/client";
import { credentialsFromEnv } from "@/lib/hotmart/client";
import { hotmartConfigProblem } from "@/lib/hotmart/config";
import { runDailyJob } from "@/lib/hotmart/daily";
import { hottokMatches } from "@/lib/hotmart/hottok";

// The API listing can take a while with many subscribers.
export const maxDuration = 300;

/**
 * Daily Hotmart job (Vercel Cron, see vercel.json). Vercel sends
 * "Authorization: Bearer <CRON_SECRET>"; anything else gets 401.
 * Can also be run by hand from Vercel → Settings → Cron Jobs → Run.
 */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  const auth = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (!secret || !hottokMatches(auth, secret)) return Response.json({ error: "unauthorized" }, { status: 401 });

  const problem = hotmartConfigProblem();
  if (problem || !process.env.DATABASE_URL) {
    console.error(`[hotmart] daily job not configured: ${problem ?? "DATABASE_URL missing"}`);
    return Response.json({ error: "not_configured" }, { status: 503 });
  }

  const report = await runDailyJob(getDb(), hotmartEnvironment(), credentialsFromEnv(), new Date(), undefined, welcomeHook);
  console.info(`[hotmart] daily job: ${JSON.stringify(report)}`);
  return Response.json(report, { headers: { "Cache-Control": "no-store" } });
}
