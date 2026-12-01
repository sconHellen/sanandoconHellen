import type { Metadata } from "next";
import Link from "next/link";
import { SoundsPlayer, type SoundItem } from "@/components/members/SoundsPlayer";
import { BACKGROUND_SOUNDS } from "@/content/meditations";
import { requireMember } from "@/lib/auth/session";
import styles from "../members.module.css";

export const metadata: Metadata = { title: "Sonidos" };

// Calm sounds only: the energising tracks (energia) stay for the breathing player.
const SOUNDS: SoundItem[] = BACKGROUND_SOUNDS.filter((s) => !s.energia).map((s) => ({
  id: s.id,
  name: s.n,
  kind: s.file.endsWith(".mp4") ? "nature" : "music",
}));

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
        <SoundsPlayer sounds={SOUNDS} />
      ) : (
        <p className={styles.notice} style={{ marginTop: 32 }}>
          Los sonidos se abren con tu plan. <Link href="/#planes">Ver los planes</Link>
        </p>
      )}
    </>
  );
}
