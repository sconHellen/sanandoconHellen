/**
 * What the public landing shows (decisions of 2026-12-02). Hidden sections are kept in the code
 * so they can come back by changing one value here.
 */
export const LANDING = {
  /** Free gift (square breathing + "Gratitud antes de abrir los ojos") with the email form. */
  gift: false,
  /** Frequently asked questions (and its FAQPage structured data). */
  faq: false, // removed again at Hellen's request (2026-12-08)
  /**
   * Premium extras that depend on the Telegram group (Hellen's plans of 2026-12-08): "Círculo de
   * Bienestar" and the weekly tips. Shown once TELEGRAM_CIRCLE_URL in config/contact.ts is set.
   */
  premiumExtras: false,
} as const;
