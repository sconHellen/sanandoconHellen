"use client";

import { useEffect, useRef, useState } from "react";
import type { Testimonial } from "@/content/testimonials";
import styles from "./Testimonials.module.css";

/**
 * "Experiencias reales" carousel: one testimonial per view on phones, two on wide screens.
 * Scroll-snap track (swipe works without JavaScript); the arrows and dots only scroll it.
 * No autoplay, so people read at their own pace.
 */
export function Testimonials({ items }: { items: Testimonial[] }) {
  const track = useRef<HTMLUListElement>(null);
  const [active, setActive] = useState(0);

  const [atEnd, setAtEnd] = useState(false);

  // The first slide fully in view is the active one; at the end of the track "next" stops.
  useEffect(() => {
    const el = track.current;
    if (!el) return;
    const update = () => {
      const slides = Array.from(el.children) as HTMLElement[];
      const step = slides.length > 1 ? slides[1]!.offsetLeft - slides[0]!.offsetLeft : el.clientWidth;
      setActive(Math.max(0, Math.min(slides.length - 1, Math.round(el.scrollLeft / step))));
      setAtEnd(el.scrollLeft + el.clientWidth >= el.scrollWidth - 4);
    };
    update();
    el.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => {
      el.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, [items.length]);

  const go = (i: number) => {
    const el = track.current;
    const slide = el?.children[Math.max(0, Math.min(items.length - 1, i))] as HTMLElement | undefined;
    if (el && slide) el.scrollTo({ left: slide.offsetLeft - el.offsetLeft, behavior: "smooth" });
  };

  return (
    <div className={styles.carousel} role="region" aria-roledescription="carrusel" aria-label="Experiencias reales">
      <ul ref={track} className={styles.track}>
        {items.map((t, i) => (
          <li key={t.who} className={styles.slide} aria-roledescription="testimonio" aria-label={`${i + 1} de ${items.length}`}>
            <blockquote>
              <p>«{t.text}»</p>
              <footer>{t.who}</footer>
            </blockquote>
          </li>
        ))}
      </ul>
      {items.length > 1 ? (
        <div className={styles.nav}>
          <button type="button" className={styles.arrow} onClick={() => go(active - 1)} disabled={active === 0} aria-label="Testimonio anterior">
            ‹
          </button>
          <div className={styles.dots}>
            {items.map((t, i) => (
              <button
                key={t.who}
                type="button"
                className={styles.dot}
                aria-label={`Ver testimonio ${i + 1}`}
                aria-current={i === active || undefined}
                onClick={() => go(i)}
              />
            ))}
          </div>
          <button type="button" className={styles.arrow} onClick={() => go(active + 1)} disabled={atEnd} aria-label="Testimonio siguiente">
            ›
          </button>
        </div>
      ) : null}
    </div>
  );
}
