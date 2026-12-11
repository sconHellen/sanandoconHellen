import type { Metadata } from "next";
import { MarketingHeader } from "@/components/MarketingHeader";
import { SiteFooter } from "@/components/SiteFooter";
import buttons from "@/components/Button.module.css";
import { signOut } from "@/app/acceso/actions";
import { requireMember } from "@/lib/auth/session";
import { getDb } from "@/db/client";
import { hasCustomOrder } from "@/lib/custom-meditation/service";
import { NightSky } from "@/components/members/NightSky";
import { AccountMenu, type AccountLink } from "@/components/members/AccountMenu";
import styles from "./layout.module.css";

// The members area must never be indexed (brief §11.1). Every page also calls requireMember()
// (layouts are not re-rendered on client navigation, so the layout alone is not a guard).
export const metadata: Metadata = {
  robots: { index: false, follow: false, nocache: true },
};

/** Personal page: same header and footer as the landing (decision of 2026-12-02). */
export default async function MembersLayout({ children }: { children: React.ReactNode }) {
  const member = await requireMember();
  const hasPlan = member.entitlements.size > 0;
  const plan = member.entitlements.has("catalog");
  const custom = member.entitlements.has("custom_meditation") || (await hasCustomOrder(getDb(), member.userId));
  const buyer = !hasPlan && custom;
  // Account menu (decision of 2026-12-11): membership only with a plan, forms only with
  // personalised meditations; data and security for everybody.
  const accountLinks: AccountLink[] = [
    { href: "/miembros/cuenta#datos", label: "Mis datos" },
    ...(plan ? [{ href: "/miembros/cuenta#membresia", label: "Mi membresía" }] : []),
    ...(custom ? [{ href: "/miembros/cuenta#formularios", label: "Mis formularios" }] : []),
    { href: "/miembros/cuenta#seguridad", label: "Seguridad de mi cuenta" },
  ];
  // One look for the whole members area: always night, the sky behind everything between
  // header and footer (decision of 2026-12-08), whatever theme the landing uses.
  return (
    <div className={`theme-night ${styles.night}`}>
      <MarketingHeader
        member={{
          account: <AccountMenu name={member.name} email={member.email} links={accountLinks} />,
          signOut: (
            <form action={signOut}>
              <button type="submit" className={`${buttons.outline} ${buttons.small}`}>
                Salir
              </button>
            </form>
          ),
        }}
      />
      <div className={styles.skyArea}>
        <NightSky className={styles.sky} />
        <main id="contenido" className={`container ${styles.main}`}>
          {hasPlan || buyer ? null : (
            <p className={styles.notice} role="status">
              Tu plan no está activo en este momento, así que el contenido aparece bloqueado. Puedes renovarlo en{" "}
              <a href="#mi-plan">Mi plan</a>.
            </p>
          )}
          {children}
        </main>
      </div>
      <SiteFooter variant="members" />
    </div>
  );
}
