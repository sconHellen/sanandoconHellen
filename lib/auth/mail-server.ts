import "server-only";
import { getDb } from "@/db/client";
import { sendEmail } from "@/lib/email/send";
import { SITE_URL } from "@/lib/site";
import { sendCustomOrderLinks, sendWelcomeLinks } from "./mailer";

/** Activation hook for the Hotmart webhook and cron: welcome links and personalised-meditation emails. */
export const welcomeHook = async (userIds: string[], approvedOrderIds: string[] = []) => {
  if (userIds.length) await sendWelcomeLinks(getDb(), sendEmail, SITE_URL, userIds, new Date());
  if (approvedOrderIds.length) await sendCustomOrderLinks(getDb(), sendEmail, SITE_URL, approvedOrderIds, new Date());
};
