/**
 * Public contact channels. Hellen's WhatsApp (Costa Rica, confirmed 2026-12-01) is used for the
 * personalised accompaniment and general questions. The Premium community group link is separate.
 */
export const WHATSAPP_NUMBER = "50663120838"; // +506 6312 0838, digits only for wa.me
export const WHATSAPP_DISPLAY = "+506 6312 0838";

/** wa.me link with an optional pre-filled message. */
export function whatsappHref(message?: string): string {
  return `https://wa.me/${WHATSAPP_NUMBER}${message ? `?text=${encodeURIComponent(message)}` : ""}`;
}

/** Premium "Círculo de Bienestar" on Telegram. [PENDIENTE: enlace del grupo] Empty = hidden. */
export const TELEGRAM_CIRCLE_URL = "";

/** Hellen's social profiles (received 2026-12-08). Footer and schema.org sameAs. */
export const SOCIAL = [
  { name: "YouTube", href: "https://www.youtube.com/channel/UCGCJEaTp1mQ5uAe9R4vn28A" },
  { name: "Instagram", href: "https://www.instagram.com/sanandocon_hellen/" },
  { name: "TikTok", href: "https://www.tiktok.com/@sanandocon_hellen" },
] as const;
