/**
 * Access emails: welcome link after a purchase, login / device-change links and the
 * "new device" notice. The sender is injected so the integration tests can capture messages
 * (routes pass lib/email/send.ts).
 */
import { and, eq, gte, inArray, isNull, lte, sql } from "drizzle-orm";
import * as schema from "../../db/schema.ts";
import type { Db } from "../../db/types.ts";
import type { EmailMessage } from "../email/send.ts";
import { CUSTOM_MEDITATION } from "../../config/custom-meditation.ts";
import { accessLinkEmail, customFormReminderEmail, customMonthOpenEmail, customOrderEmail, customReadyEmail, newDeviceEmail } from "../email/templates.ts";
import { isOff, preferenceToken, unsubscribeLinks } from "../email/preferences.ts";
import { premiumCustomState } from "../custom-meditation/service.ts";
import { createAccessLink, type LinkPurpose } from "./service.ts";

export type Sender = (msg: EmailMessage) => Promise<void>;

const { auditLog, orders, users } = schema;

export const confirmUrl = (base: string, token: string) => `${base}/acceso/confirmar?token=${encodeURIComponent(token)}`;
export const revokeUrl = (base: string, token: string) => `${base}/acceso/no-fui-yo?token=${encodeURIComponent(token)}`;

async function userById(db: Db, userId: string) {
  const rows = await db.select({ email: users.email, name: users.name, deletedAt: users.deletedAt, suspendedAt: users.suspendedAt }).from(users).where(eq(users.id, userId)).limit(1);
  const u = rows[0];
  return u && !u.deletedAt && !u.suspendedAt ? u : null;
}

/** Creates a single-use link and emails it. */
export async function sendAccessLink(db: Db, send: Sender, base: string, userId: string, purpose: Exclude<LinkPurpose, "revoke_device">, now: Date): Promise<boolean> {
  const user = await userById(db, userId);
  if (!user) return false;
  const token = await createAccessLink(db, userId, purpose, now);
  await send({ to: user.email, ...accessLinkEmail({ name: user.name, url: confirmUrl(base, token), welcome: purpose === "welcome" }) });
  await db.insert(auditLog).values({ actorUserId: userId, action: "access_link_sent", subjectType: "user", subjectId: userId, metadata: { purpose } });
  return true;
}

/** Welcome links for users whose access just started (called after the Hotmart transaction). */
export async function sendWelcomeLinks(db: Db, send: Sender, base: string, userIds: string[], now: Date): Promise<void> {
  for (const id of userIds) {
    try {
      await sendAccessLink(db, send, base, id, "welcome", now);
    } catch (e) {
      // The buyer can still ask for a link at /acceso/entrar; log and continue with the rest.
      console.error(`[access] welcome email failed for user ${id}: ${e instanceof Error ? e.message : e}`);
    }
  }
}

/** "Tu cuenta se abrió en un nuevo dispositivo", with a link that revokes the NEW device. */
export async function sendNewDeviceNotice(db: Db, send: Sender, base: string, userId: string, deviceId: string, label: string, now: Date): Promise<void> {
  const user = await userById(db, userId);
  if (!user) return;
  const token = await createAccessLink(db, userId, "revoke_device", now, deviceId);
  await send({ to: user.email, ...newDeviceEmail({ name: user.name, deviceLabel: label, when: now, revokeUrl: revokeUrl(base, token) }) });
}

/** After a personalised-meditation purchase: a sign-in link to tell Hellen what to work on. */
export async function sendCustomOrderLinks(db: Db, send: Sender, base: string, orderIds: string[], now: Date): Promise<void> {
  for (const orderId of orderIds) {
    try {
      const rows = await db.select({ userId: orders.userId }).from(orders).where(eq(orders.id, orderId)).limit(1);
      const user = rows[0] && (await userById(db, rows[0].userId));
      if (!rows[0] || !user) continue;
      const token = await createAccessLink(db, rows[0].userId, "welcome", now);
      await send({
        to: user.email,
        ...customOrderEmail({ name: user.name, url: confirmUrl(base, token), loginUrl: `${base}/acceso/entrar`, dueDays: CUSTOM_MEDITATION.dueDays }),
      });
      await db.insert(auditLog).values({ actorUserId: rows[0].userId, action: "access_link_sent", subjectType: "order", subjectId: orderId, metadata: { purpose: "custom_meditation" } });
    } catch (e) {
      // The buyer can still ask for a link at /acceso/entrar.
      console.error(`[custom] purchase email failed for order ${orderId}: ${e instanceof Error ? e.message : e}`);
    }
  }
}

/** "Tu meditación personalizada está lista". */
/** "Your meditation is ready": to the account email and, if different, the one given in the form. */
export async function sendCustomReady(db: Db, send: Sender, base: string, userId: string, formEmail?: string | null): Promise<void> {
  const user = await userById(db, userId);
  if (!user) return;
  const mail = customReadyEmail({ name: user.name, url: `${base}/miembros#personalizada` });
  await send({ to: user.email, ...mail });
  if (formEmail && formEmail.toLowerCase() !== user.email.toLowerCase()) await send({ to: formEmail, ...mail });
}

/**
 * Premium members whose monthly personalised meditation is open get ONE email per cycle
 * (decision of 2026-12-08). Run daily by the cron; the audit log remembers who was emailed.
 */
export async function sendCustomMonthOpen(db: Db, send: Sender, base: string, now: Date): Promise<{ sent: number; failed: number }> {
  const premium = await db
    .selectDistinct({ userId: schema.subscriptions.userId })
    .from(schema.subscriptions)
    .innerJoin(users, eq(users.id, schema.subscriptions.userId))
    .where(and(eq(schema.subscriptions.tier, "premium"), inArray(schema.subscriptions.status, ["active", "canceled"]), isNull(users.deletedAt)));
  let sent = 0;
  let failed = 0;
  for (const { userId } of premium) {
    const state = await premiumCustomState(db, userId, now);
    if (!state?.allowance.canRequest) continue;
    const cycle = state.allowance.cycleStart.toISOString();
    const done = await db
      .select({ id: auditLog.id })
      .from(auditLog)
      .where(and(eq(auditLog.action, "custom_month_open_mailed"), eq(auditLog.subjectId, state.subscriptionId), sql`${auditLog.metadata}->>'cycleStart' = ${cycle}`))
      .limit(1);
    if (done[0]) continue;
    const user = await userById(db, userId);
    if (!user || (await isOff(db, user.email, "custom_month"))) continue;
    try {
      const links = unsubscribeLinks(base, await preferenceToken(db, user.email), "custom_month");
      await send({
        to: user.email,
        unsubscribe: links.oneClick,
        ...customMonthOpenEmail({ name: user.name, url: `${base}/miembros#personalizada`, dueDays: CUSTOM_MEDITATION.dueDays, yearlyLeft: state.allowance.yearly?.left ?? null, unsubscribeUrl: links.page }),
      });
      await db.insert(auditLog).values({ actorUserId: userId, action: "custom_month_open_mailed", subjectType: "subscription", subjectId: state.subscriptionId, metadata: { cycleStart: cycle } });
      sent++;
    } catch (e) {
      failed++;
      console.error(`[custom] month-open email failed: ${e instanceof Error ? e.message : e}`);
    }
  }
  return { sent, failed };
}

const DAY = 86_400_000;

/**
 * One reminder to whoever bought a personalised meditation (or a pack) and has not sent any form
 * after CUSTOM_MEDITATION.reminderDays, with a fresh sign-in link. Run daily by the cron; the
 * audit log remembers which orders were reminded. Orders older than reminderMaxDays are skipped.
 */
export async function sendCustomFormReminders(db: Db, send: Sender, base: string, now: Date): Promise<{ sent: number; failed: number }> {
  const { reminderDays, reminderMaxDays, dueDays } = CUSTOM_MEDITATION;
  const due = await db
    .select({ orderId: orders.id, userId: orders.userId, serviceKey: orders.serviceKey })
    .from(orders)
    .where(
      and(
        inArray(orders.serviceKey, ["custom_meditation", "custom_pack"]),
        eq(orders.status, "approved"),
        lte(orders.createdAt, new Date(now.getTime() - reminderDays * DAY)),
        gte(orders.createdAt, new Date(now.getTime() - reminderMaxDays * DAY)),
        sql`not exists (select 1 from ${schema.customMeditations} where ${schema.customMeditations.orderId} = ${orders.id})`,
        sql`not exists (select 1 from ${auditLog} where ${auditLog.action} = 'custom_form_reminder_mailed' and ${auditLog.subjectId} = ${orders.id}::text)`,
      ),
    );
  let sent = 0;
  let failed = 0;
  for (const o of due) {
    const user = await userById(db, o.userId);
    if (!user) continue;
    try {
      const token = await createAccessLink(db, o.userId, "welcome", now);
      await send({
        to: user.email,
        ...customFormReminderEmail({ name: user.name, url: confirmUrl(base, token), loginUrl: `${base}/acceso/entrar`, dueDays, pack: o.serviceKey === "custom_pack" }),
      });
      await db.insert(auditLog).values({ actorUserId: o.userId, action: "custom_form_reminder_mailed", subjectType: "order", subjectId: o.orderId });
      sent++;
    } catch (e) {
      failed++;
      console.error(`[custom] form reminder failed for order ${o.orderId}: ${e instanceof Error ? e.message : e}`);
    }
  }
  return { sent, failed };
}
