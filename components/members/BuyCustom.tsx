import buttons from "@/components/Button.module.css";
import { CheckoutButton } from "@/components/checkout/CheckoutButton";
import { formatUsd, SERVICES } from "@/config/plans";
import m from "@/app/(members)/miembros/members.module.css";

/**
 * Buy a personalised meditation from inside Mi espacio (Mensual, Anual Bienestar and people who
 * only bought one). Same consent screen as the landing; the purchase shows up here on its own.
 */
const price = (usd: number | null) => (usd === null ? "" : ` · ${formatUsd(usd)} USD`);

export function BuyCustom({ email, title, lead }: { email: string; title: string; lead: string }) {
  return (
    <div className={m.notice}>
      <p>
        <strong>{title}</strong> {lead}
      </p>
      <div className={m.row}>
        <CheckoutButton item="custom_meditation" className={`${buttons.primary} ${buttons.small}`} label={`1 meditación${price(SERVICES.custom_meditation.priceUsd)}`} />
        <CheckoutButton item="custom_pack" className={`${buttons.outline} ${buttons.small}`} label={`Paquete de 3${price(SERVICES.custom_pack.priceUsd)}`} />
      </div>
      <p className={m.meta}>
        En Hotmart, paga con el mismo correo de tu cuenta (<strong>{email}</strong>) para que la compra aparezca aquí.
      </p>
    </div>
  );
}
