"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useRef, useState } from "react";
import buttons from "@/components/Button.module.css";
import { LockIcon, PlayIcon } from "@/components/icons";
import { BREATHINGS } from "@/content/breathing";
import { MEDITATION_GROUPS, type CatalogItem } from "@/content/catalog";
import { MEDITATIONS, descriptionOf, type Meditation } from "@/content/meditations";
import { breathingState, meditationState, type ItemState } from "@/lib/catalog-access";
import { CALM_SOUNDS } from "@/lib/members/sounds";
import { SubscribeNotice } from "@/components/subscribe/SubscribeNotice";
import { GIFT_EVENT, OPEN_ITEM_EVENT, type CatalogKind, type OpenItemDetail } from "@/lib/landing-events";
import type { ViewerAccess } from "@/lib/media/breathing-assets";
import styles from "./Catalog.module.css";

// The player (engine, canvas, Web Audio) is only downloaded when a breathing is opened.
const MeditationPlayer = dynamic(() => import("@/components/meditation/MeditationPlayer").then((m) => m.MeditationPlayer), {
  ssr: false,
  loading: () => <p className={styles.loading}>Preparando tu espacio…</p>,
});

const BreathingPlayer = dynamic(() => import("@/components/breathing/BreathingPlayer").then((m) => m.BreathingPlayer), {
  ssr: false,
  loading: () => <p className={styles.loading}>Preparando tu espacio…</p>,
});

function Badge({ state }: { state: ItemState }) {
  if (state === "available")
    return (
      <span className={styles.available}>
        <PlayIcon size={11} /> Disponible
      </span>
    );
  if (state === "soon") return <span className={styles.soon}>Próximamente</span>;
  if (state === "locked-gift")
    return (
      <span className={styles.giftTag}>
        <LockIcon size={14} /> Con tu regalo
      </span>
    );
  return (
    <span className={styles.lock} role="img" aria-label="Bloqueada">
      <LockIcon />
    </span>
  );
}

interface Opened {
  kind: CatalogKind;
  id: string;
  /** Needs a plan: the reminder opens on top of the details. */
  locked?: boolean;
}

/**
 * Landing catalogue lists. `show="meditations"`: the six meditation groups.
 * `show="breathings"`: the 22 breathings ("Espacio para respirar", its own section).
 * Every item opens in a dialog; items that need a plan also show a short reminder to subscribe on top
 * ("Ahora no" leaves the details visible).
 */
export function Catalog({ initialAccess, show }: { initialAccess: ViewerAccess; show: "meditations" | "breathings" }) {
  const ownKind: CatalogKind = show === "breathings" ? "breathing" : "meditation";
  const [access, setAccess] = useState(initialAccess);
  const [opened, setOpened] = useState<Opened | null>(null);
  const [notice, setNotice] = useState(false);
  const dialogRef = useRef<HTMLDialogElement>(null);

  const close = useCallback(() => {
    dialogRef.current?.close();
    setOpened(null);
  }, []);

  useEffect(() => {
    if (opened && !dialogRef.current?.open) dialogRef.current?.showModal();
    // After the details dialog, so the reminder lands on top of it.
    if (opened?.locked) setNotice(true);
  }, [opened]);

  useEffect(() => {
    const onGift = () => setAccess((a) => ({ ...a, gift: true }));
    const onOpen = (e: Event) => {
      const detail = (e as CustomEvent<OpenItemDetail>).detail;
      if (detail.kind === ownKind) setOpened(detail); // each list opens only its own items
    };
    window.addEventListener(GIFT_EVENT, onGift);
    window.addEventListener(OPEN_ITEM_EVENT, onOpen);
    return () => {
      window.removeEventListener(GIFT_EVENT, onGift);
      window.removeEventListener(OPEN_ITEM_EVENT, onOpen);
    };
  }, [ownKind]);

  const row = (kind: CatalogKind, id: string, title: string, state: ItemState, sub?: string) => (
    <li key={id}>
      {state === "soon" ? (
        <span className={styles.item}>
          <span className={styles.itemText}>
            <span>{title}</span>
            {sub ? <span className={styles.sub}>{sub}</span> : null}
          </span>
          <Badge state={state} />
        </span>
      ) : (
        <button
          type="button"
          className={`${styles.item} ${state === "available" ? styles.itemOpen : ""}`}
          onClick={() => setOpened({ kind, id, locked: state === "locked-plan" })}
          aria-haspopup="dialog"
        >
          <span className={styles.itemText}>
            <span>{title}</span>
            {sub ? <span className={styles.sub}>{sub}</span> : null}
          </span>
          <Badge state={state} />
        </button>
      )}
    </li>
  );

  const meditation = opened?.kind === "meditation" ? findMeditation(opened.id) : null;

  return (
    <>
      <SubscribeNotice open={notice} onClose={() => setNotice(false)} what={show === "breathings" ? "Esta respiración" : "Esta meditación"} onPlans={close} />
      {show === "meditations" ? (
        <div className={styles.groups}>
          {MEDITATION_GROUPS.map((group) => (
            <article key={group.slug} className={styles.group}>
              <h3>{group.title}</h3>
              <p className={styles.groupSub}>{group.subtitle}</p>
              <ul>
                {group.items.map((it) =>
                  row("meditation", it.slug, it.title, meditationState(it.availability, access), `${it.minutes} min · ${it.purpose}`),
                )}
              </ul>
            </article>
          ))}
        </div>
      ) : (
        <div className={styles.group}>
          <ul className={styles.breathingList}>
            {BREATHINGS.map((b) => row("breathing", b.id, b.n, breathingState(b.id, access), b.p))}
          </ul>
        </div>
      )}

      <dialog
        ref={dialogRef}
        className={opened?.kind === "breathing" ? styles.dialogRitual : styles.dialog}
        aria-labelledby="dialog-title"
        onClose={() => setOpened(null)}
        onClick={(e) => {
          if (e.target === e.currentTarget) close(); // click on the backdrop
        }}
      >
        {opened ? (
          <div className={styles.dialogBody}>
            <button type="button" className={styles.close} onClick={close} aria-label="Cerrar">
              ×
            </button>
            {opened.kind === "breathing" ? (
              <BreathingPlayer key={opened.id} breathingId={opened.id} initialAccess={access} onLeave={close} />
            ) : meditation ? (
              <MeditationPanel item={meditation.item} group={meditation.group} state={meditationState(meditation.item.availability, access)} hasPlan={access.breathing} onLeave={close} />
            ) : null}
          </div>
        ) : null}
      </dialog>
    </>
  );
}

function findMeditation(slug: string): { item: CatalogItem; group: string } | null {
  for (const g of MEDITATION_GROUPS) {
    const item = g.items.find((i) => i.slug === slug);
    if (item) return { item, group: g.title };
  }
  return null;
}

/** Renders a line that may contain <em> emphasis (from Hellen's data) without injecting HTML. */
function Emph({ text }: { text: string }) {
  const parts = text.split(/(<em>.*?<\/em>)/g);
  return (
    <>
      {parts.map((p, i) => (p.startsWith("<em>") ? <em key={i}>{p.slice(4, -5)}</em> : <span key={i}>{p.replace(/<[^>]*>/g, "")}</span>))}
    </>
  );
}

function MeditationPanel({ item, group, state, hasPlan, onLeave }: { item: CatalogItem; group: string; state: ItemState; hasPlan: boolean; onLeave: () => void }) {
  const m: Meditation | undefined = MEDITATIONS[item.slug];
  const sky = m ? `linear-gradient(160deg, rgb(${m.top.join(",")}), rgb(${m.bot.join(",")}))` : undefined;
  if (state === "available" && m) {
    // With the gift only the suggested background is open; with a plan, every calm sound.
    const sounds = (hasPlan ? CALM_SOUNDS : CALM_SOUNDS.filter((s) => s.id === m.sug)).map(({ id, name }) => ({ id, name }));
    return (
      <div className={styles.meditation}>
        <span className="eyebrow">{group}</span>
        <h2 id="dialog-title">{item.title}</h2>
        <p className={styles.medMeta}>
          {item.minutes} minutos · {item.purpose}
        </p>
        <MeditationPlayer
          meditation={{ id: m.id, n: m.n, group: m.group, end: m.end, a: m.a, top: m.top, bot: m.bot, ch: m.ch, ln: m.ln, env: m.env, sug: m.sug, music: m.music }}
          sounds={sounds}
          trackProgress={hasPlan}
        />
        <p className="lead">{descriptionOf(m)}</p>
        <MeditationAbout m={m} />
      </div>
    );
  }
  return (
    <div className={styles.meditation}>
      <div className={styles.videoFrame} style={sky ? { background: sky, color: m!.a } : undefined} aria-hidden="true">
        {state === "available" ? <PlayIcon size={40} /> : <LockIcon size={36} />}
        {m ? (
          <span className={styles.frameLine}>
            <Emph text={m.ln[0]?.[1] ?? m.n} />
          </span>
        ) : null}
      </div>
      <span className="eyebrow">{group}</span>
      <h2 id="dialog-title">{item.title}</h2>
      <p className={styles.medMeta}>
        {item.minutes} minutos · {item.purpose}
      </p>
      {m ? <p className="lead">{descriptionOf(m)}</p> : null}

      {state === "available" ? (
        <p className={styles.notice}>Ya es tuya. Muy pronto podrás escucharla aquí, con su música y su escena.</p>
      ) : state === "locked-gift" ? (
        <>
          <p className={styles.notice}>Esta meditación es parte de tu regalo gratis: déjame tu correo y se abre.</p>
          <a className={buttons.primary} href="#regalo" onClick={onLeave}>
            Recibir mi regalo gratis
          </a>
        </>
      ) : state === "soon" ? (
        <p className={styles.notice}>Muy pronto en este espacio.</p>
      ) : (
        <>
          <p className={styles.notice}>Se abre con cualquiera de los planes.</p>
          <a className={buttons.primary} href="/#planes" onClick={onLeave}>
            Ver los planes
          </a>
        </>
      )}

      <MeditationAbout m={m} />
    </div>
  );
}

function MeditationAbout({ m }: { m: Meditation | undefined }) {
  return (
    <>
      {m && m.ben.length ? (
        <div className={styles.about}>
          <b>Lo que te puede regalar</b>
          <ul>
            {m.ben.map((b) => (
              <li key={b}>{b}</li>
            ))}
          </ul>
        </div>
      ) : null}
      {m?.dato ? (
        <div className={styles.about}>
          <b>Un dato curioso</b>
          <p>{m.dato}</p>
        </div>
      ) : null}
    </>
  );
}
