import type { Metadata } from "next";
import { requireMember } from "@/lib/auth/session";
import Image from "next/image";
import Link from "next/link";
import buttons from "@/components/Button.module.css";
import { PlayIcon } from "@/components/icons";
import { MEDITATIONS } from "@/content/meditations";
import { resumeCandidate } from "@/lib/members/catalog";
import { syncedDb } from "@/lib/members/server";
import { minutesLabel, percent, skyOf } from "@/lib/members/view";
import styles from "./page.module.css";
import m from "./members.module.css";
import heroPhoto from "@/public/images/hellen-cuencos.jpg";

export const metadata: Metadata = { title: "Inicio" };

export default async function MembersHome() {
  const member = await requireMember();
  const resume = member.entitlements.has("catalog") ? await resumeCandidate(await syncedDb(), member.userId) : null;
  const resumeMed = resume && Object.hasOwn(MEDITATIONS, resume.id) ? MEDITATIONS[resume.id] : undefined;
  return (
    <>
    <section className={styles.hero}>
      <div className={styles.text}>
        <span className="eyebrow">{member.name ? `Hola, ${member.name}` : "Tu refugio de calma"}</span>
        <h1 className={styles.display}>
          Respira. Suelta.
          <br />
          <em>Vuelve a ti.</em>
        </h1>
        <p className={styles.lead}>
          Meditaciones guiadas, respiraciones conscientes y sonidos para sanar, creados con amor por Hellen. Un espacio
          para cuando la vida te pide una pausa.
        </p>
        <div className={styles.ctas}>
          <Link className={buttons.primary} href="/miembros/meditaciones">
            Empieza a meditar
          </Link>
          <Link className={buttons.outline} href="/miembros/sesiones">
            Sesión uno a uno
          </Link>
        </div>
      </div>
      <div className={styles.visual}>
        <span className={`${styles.blob} ${styles.blobA}`} aria-hidden="true" />
        <span className={`${styles.blob} ${styles.blobB}`} aria-hidden="true" />
        <div className={styles.photo}>
          <Image
            src={heroPhoto}
            alt="Hellen meditando junto a cuencos tibetanos"
            priority
            sizes="(min-width: 1024px) 340px, 76vw"
            placeholder="blur"
          />
        </div>
      </div>
    </section>
      {resume && resumeMed ? (
        <section className={m.section} aria-labelledby="retomar">
          <h2 id="retomar">Retomar donde lo dejaste</h2>
          <div className={m.resume}>
            <div className={m.art} style={skyOf(resumeMed)} aria-hidden="true" />
            <div>
              <span className={m.meta}>
                {resumeMed.group} · {minutesLabel(resumeMed.end)}
              </span>
              <h3>{resumeMed.n}</h3>
              <div className={m.bar} role="img" aria-label={`Escuchada al ${percent(resume.position, resumeMed.end)} %`}>
                <span style={{ width: `${percent(resume.position, resumeMed.end)}%` }} />
              </div>
            </div>
            <Link className={buttons.primary} href={`/miembros/meditaciones/${resumeMed.id}`}>
              <PlayIcon /> Continuar
            </Link>
          </div>
        </section>
      ) : null}
      <section className={m.section} aria-labelledby="explora">
        <h2 id="explora">Tu espacio</h2>
        <div className={m.tiles}>
          <Link className={m.tile} href="/miembros/meditaciones">
            <strong>Meditaciones</strong>
            <span>19 recorridos guiados por Hellen</span>
          </Link>
          <Link className={m.tile} href="/miembros/respiraciones">
            <strong>Respiraciones</strong>
            <span>22 técnicas para volver al presente</span>
          </Link>
          <Link className={m.tile} href="/miembros/sonidos">
            <strong>Sonidos</strong>
            <span>Sin palabras, solo calma</span>
          </Link>
          <Link className={m.tile} href="/miembros/sesiones">
            <strong>Sesiones 1 a 1</strong>
            <span>Un acompañamiento hecho para ti</span>
          </Link>
        </div>
      </section>
    </>
  );
}
