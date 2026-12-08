"use client";

import { useEffect, useRef } from "react";

/**
 * Animated night sky of Hellen's "Espacio para meditar" design: twinkling stars, golden dust
 * rising, an occasional shooting star. Fills its positioned parent; pauses when off screen or
 * hidden, and draws a single still frame with prefers-reduced-motion.
 */
export function NightSky({ className }: { className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const c = ref.current;
    const g = c?.getContext("2d");
    if (!c || !g) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let W = 0;
    let H = 0;
    const D = Math.min(2, window.devicePixelRatio || 1);
    const size = () => {
      W = c.clientWidth;
      H = c.clientHeight;
      c.width = W * D;
      c.height = H * D;
      g.setTransform(D, 0, 0, D, 0, 0);
    };
    // Same seeded positions every time, as in the design.
    let seed = 7;
    const R = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const stars = Array.from({ length: 200 }, () => ({ x: R(), y: R(), s: R() * 1.4 + 0.2, t: R() * 6, v: R() * 0.6 + 0.2 }));
    const dust = Array.from({ length: 36 }, () => ({ x: R(), s: R() * 2 + 1, v: R() * 0.4 + 0.1, p: R() * 6 }));
    let shooting: { x: number; y: number; t: number } | null = null;

    const draw = (ms: number) => {
      const T = ms / 1000;
      const sky = g.createLinearGradient(0, 0, 0, H);
      sky.addColorStop(0, "#07061a");
      sky.addColorStop(0.55, "#1a1236");
      sky.addColorStop(1, "#2e1f3e");
      g.fillStyle = sky;
      g.fillRect(0, 0, W, H);
      const glow = g.createRadialGradient(W * 0.8, H * 0.2, 0, W * 0.8, H * 0.2, W * 0.7);
      glow.addColorStop(0, "rgba(150,120,230,.16)");
      glow.addColorStop(1, "rgba(150,120,230,0)");
      g.fillStyle = glow;
      g.fillRect(0, 0, W, H);
      for (const o of stars) {
        g.fillStyle = `rgba(255,250,240,${0.25 + 0.5 * Math.abs(Math.sin(T * o.v + o.t))})`;
        g.fillRect(o.x * W, o.y * H, o.s, o.s);
      }
      for (const d of dust) {
        const q = (T * d.v * 0.03 + d.p) % 1;
        g.fillStyle = `rgba(255,220,160,${0.5 * Math.sin(Math.PI * q)})`;
        g.beginPath();
        g.arc(d.x * W + Math.sin(T * 0.3 + d.p) * 20, H * (1 - q), d.s, 0, 7);
        g.fill();
      }
      if (still) return;
      if (!shooting && Math.random() < 0.003) shooting = { x: Math.random() * W * 0.8, y: Math.random() * H * 0.35, t: 0 };
      if (shooting) {
        shooting.t += 0.02;
        const x = shooting.x + shooting.t * 260;
        const y = shooting.y + shooting.t * 110;
        const a = Math.sin(Math.PI * Math.min(1, shooting.t));
        const line = g.createLinearGradient(x - 90, y - 38, x, y);
        line.addColorStop(0, "rgba(255,255,255,0)");
        line.addColorStop(1, `rgba(255,250,235,${a})`);
        g.strokeStyle = line;
        g.lineWidth = 1.5;
        g.beginPath();
        g.moveTo(x - 90, y - 38);
        g.lineTo(x, y);
        g.stroke();
        if (shooting.t > 1) shooting = null;
      }
    };

    let frame = 0;
    let visible = true;
    const loop = (ms: number) => {
      draw(ms);
      frame = visible && !document.hidden ? requestAnimationFrame(loop) : 0;
    };
    const start = () => {
      if (!still && !frame && visible && !document.hidden) frame = requestAnimationFrame(loop);
    };
    size();
    draw(still ? 2000 : performance.now());
    const ro = new ResizeObserver(() => {
      size();
      draw(still ? 2000 : performance.now());
    });
    ro.observe(c);
    const io = new IntersectionObserver(([e]) => {
      visible = Boolean(e?.isIntersecting);
      start();
    });
    io.observe(c);
    document.addEventListener("visibilitychange", start);
    start();
    return () => {
      cancelAnimationFrame(frame);
      ro.disconnect();
      io.disconnect();
      document.removeEventListener("visibilitychange", start);
    };
  }, []);

  return <canvas ref={ref} className={className} aria-hidden="true" />;
}
