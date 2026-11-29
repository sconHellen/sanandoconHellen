import { hotmartEnvironment, type HotmartEnvironment } from "../../config/plans.ts";

/**
 * Refuses dangerous combinations: the production deployment must talk to the production
 * Hotmart account, and Preview/Development must never use production (brief §4.3: a sandbox
 * webhook can never write to the production database, and vice versa).
 */
export function hotmartConfigProblem(env: Record<string, string | undefined> = process.env): string | null {
  const hm: HotmartEnvironment = hotmartEnvironment(env);
  const vercel = env.VERCEL_ENV;
  if (vercel === "production" && hm !== "production") return "Production deployment with HOTMART_ENV not set to production";
  if (vercel && vercel !== "production" && hm === "production") return "Preview/Development deployment with HOTMART_ENV=production";
  return null;
}
