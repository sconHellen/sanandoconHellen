/**
 * Daily Hotmart job: retry failed/pending events, then reconcile subscriptions with the API.
 * Each reconciliation change runs in its own transaction, so one bad record never blocks the rest.
 */
import { subscriptionProductIds, type HotmartEnvironment } from "../../config/plans.ts";
import * as schema from "../../db/schema.ts";
import { createHotmartClient, type HotmartCredentials } from "./client.ts";
import { planReconciliation } from "./reconcile.ts";
import { applyEffects, reprocessPending, subscriptionsByCode, type ActivationHook, type Db } from "./repo.ts";

export interface DailyReport {
  retried: { processed: number; ignored: number; failed: number };
  reconcile: { products: number; remote: number; created: number; updated: number; unchanged: number; skipped: number; errors: string[] } | { skipped: string };
}

export async function runDailyJob(db: Db, env: HotmartEnvironment, credentials: HotmartCredentials | null, now = new Date(), fetchImpl?: typeof fetch, onActivated?: ActivationHook): Promise<DailyReport> {
  const retried = await reprocessPending(db, env, 10, now, onActivated);

  const products = subscriptionProductIds(env);
  let reconcile: DailyReport["reconcile"];
  if (!credentials) reconcile = { skipped: "HOTMART_CLIENT_ID / HOTMART_CLIENT_SECRET / HOTMART_BASIC_TOKEN not set" };
  else if (!products.length) reconcile = { skipped: "no subscription product ids in config/plans.ts" };
  else {
    const client = createHotmartClient({ env, credentials, fetchImpl });
    const r = { products: products.length, remote: 0, created: 0, updated: 0, unchanged: 0, skipped: 0, errors: [] as string[] };
    for (const productId of products) {
      try {
        const remote = await client.listSubscriptions(productId);
        r.remote += remote.length;
        const local = await subscriptionsByCode(db, remote.map((i) => i.subscriber_code).filter(Boolean));
        const plan = planReconciliation(remote, local, env, now);
        r.created += plan.created;
        r.updated += plan.updated;
        r.unchanged += plan.unchanged;
        r.skipped += plan.skipped;
        for (const fx of plan.effects) {
          try {
            const { activated } = await db.transaction((tx) => applyEffects(tx, [fx], now, "reconcile"));
            if (activated.length && onActivated) await onActivated(activated).catch((e) => r.errors.push(`welcome: ${e instanceof Error ? e.message : e}`));
          } catch (e) {
            r.errors.push(`${"subscriberCode" in fx ? fx.subscriberCode : fx.type}: ${e instanceof Error ? e.message : e}`);
          }
        }
      } catch (e) {
        r.errors.push(`product ${productId}: ${e instanceof Error ? e.message : e}`);
      }
    }
    reconcile = r;
  }

  await db.insert(schema.auditLog).values({ action: "hotmart_daily", metadata: { env, retried, reconcile } as unknown as Record<string, unknown> });
  return { retried, reconcile };
}
