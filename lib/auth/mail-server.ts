import "server-only";
import { getDb } from "@/db/client";
import { sendEmail } from "@/lib/email/send";
import { SITE_URL } from "@/lib/site";
import { sendWelcomeLinks } from "./mailer";

/** Activation hook for the Hotmart webhook and cron: emails the welcome link. */
export const welcomeHook = (userIds: string[]) => sendWelcomeLinks(getDb(), sendEmail, SITE_URL, userIds, new Date());
