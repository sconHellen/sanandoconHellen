/**
 * Tienda de experiencias (PDF, page 7): one-off purchases without a subscription. Everything is
 * listed here; `visible` decides what the public sees (2026-12-06: only the personalised
 * meditation; 2026-12-08: hidden too, Premium includes it — the section disappears when nothing is
 * visible). Prices and Hotmart links: the service ones live in config/plans.ts.
 */
import { SERVICES, type ServiceKey } from "./plans.ts";

export type StoreTone = "lavender" | "celeste" | "rose" | "sand";

export interface StoreItem {
  key: string;
  title: string;
  line: string;
  priceUsd: number;
  cta: string;
  tone: StoreTone;
  /** Hotmart service in config/plans.ts, when it exists. */
  service?: ServiceKey;
  visible: boolean;
}

export const STORE: StoreItem[] = [
  { key: "custom_meditation", title: "Meditación personalizada", line: "Creada exclusivamente para ti, con tu nombre y tu historia.", priceUsd: SERVICES.custom_meditation.priceUsd ?? 22, cta: "Comprar", tone: "lavender", service: "custom_meditation", visible: false },
  { key: "one_on_one", title: "Sesión privada 1 a 1", line: "60 minutos de acompañamiento por videollamada.", priceUsd: SERVICES.one_on_one.priceUsd ?? 55, cta: "Reservar sesión", tone: "celeste", service: "one_on_one", visible: false },
  { key: "journal", title: "Diario de sanación emocional", line: "Journal digital descargable.", priceUsd: 9.9, cta: "Comprar", tone: "rose", visible: false },
  { key: "sound_journey", title: "Viaje sonoro con cuencos", line: "Colección de sesiones sonoras.", priceUsd: 12.9, cta: "Comprar", tone: "sand", visible: false },
];
