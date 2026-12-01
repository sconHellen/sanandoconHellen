import type { Metadata } from "next";
import Link from "next/link";
import { SoundsPlayer } from "@/components/members/SoundsPlayer";
import { CALM_SOUNDS } from "@/lib/members/sounds";
import { requireMember } from "@/lib/auth/session";
import styles from "../members.module.css";

export const metadata: Metadata = { title: "Sonidos" };


export default async function SoundsTab() {
  const member = await requireMember();
  return (
    <>
      <header className={styles.intro}>
        <span className="eyebrow">Solo sonidos</span>
        <h1>Sin palabras, solo calma</h1>
        <p className="lead">Para relajarte, concentrarte o descansar antes de dormir. Elige uno, ajusta el volumen y, si quieres, que se apague solo.</p>
      </header>
      {member.entitlements.has("sounds") ? (
        <SoundsPlayer sounds={CALM_SOUNDS} />
      ) : (
        <p className={styles.notice} style={{ marginTop: 32 }}>
          Los sonidos se abren con tu plan. <Link href="/#planes">Ver los planes</Link>
        </p>
      )}
    </>
  );
}
