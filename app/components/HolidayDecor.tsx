"use client";

// Christmas decorations, controlled by app/lib/holiday-theme.ts (on/off switch + dates).
// See AGENTS.md "Holiday theme".
//
// Snow: ONE <canvas> drawn with requestAnimationFrame. This replaced an earlier version made of
// ~90 animated DOM elements with CSS blur, which lagged on Android (Dec 20 2026). Rules:
// - Falls OVER the page content (owner's choice): z-index 40, above the page and its sticky bars,
//   below the phone header (50), the iPhone install banner (45) and popups/modals (70+).
//   pointer-events: none, so every tap goes through to the page.
// - The site's own background (Background.tsx, orange sparkles) stays as it is.
// - No CSS filter/blur and no per-frame gradients: each flake look is drawn ONCE into a small
//   sprite canvas, then copied with drawImage. Depth comes from size, speed and opacity.
// - Fewer flakes on phones and on low-end devices, canvas resolution capped, 30 fps on phones
//   and low-end devices. Stops completely while the tab is hidden.
// - prefers-reduced-motion: one still frame, no animation.
// - Rendered only in the browser after load: server HTML unchanged, no server work.

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { useHolidayTheme } from "@/app/lib/holiday-theme";

type Kind = "dot" | "soft" | "bokeh" | "crystal";

type Flake = {
  kind: Kind;
  x: number;
  y: number;
  size: number; // CSS px
  speed: number; // CSS px per second
  alpha: number;
  swayAmp: number;
  swayFreq: number;
  phase: number;
  rot: number;
  rotSpeed: number;
};

// Per kind: share of the flakes, size range, fall speed range (px/s), opacity range.
const KINDS: Record<Kind, { share: number; size: [number, number]; speed: [number, number]; alpha: [number, number] }> = {
  dot: { share: 0.48, size: [2, 3.5], speed: [18, 34], alpha: [0.45, 0.8] },
  soft: { share: 0.34, size: [5, 9], speed: [38, 60], alpha: [0.7, 0.95] },
  bokeh: { share: 0.08, size: [16, 28], speed: [70, 95], alpha: [0.12, 0.22] },
  crystal: { share: 0.1, size: [13, 20], speed: [32, 50], alpha: [0.55, 0.85] },
};

const rand = (min: number, max: number) => min + Math.random() * (max - min);

function makeSprite(kind: Kind): HTMLCanvasElement {
  const px = 64; // sprite drawn once at 64x64 and scaled down when copied
  const c = document.createElement("canvas");
  c.width = px;
  c.height = px;
  const g = c.getContext("2d");
  if (!g) return c;
  const r = px / 2;
  if (kind === "crystal") {
    g.translate(r, r);
    g.strokeStyle = "#ffffff";
    g.lineWidth = 3;
    g.lineCap = "round";
    g.shadowColor = "rgba(200,225,255,0.9)";
    g.shadowBlur = 6;
    for (let i = 0; i < 6; i++) {
      g.save();
      g.rotate((i * Math.PI) / 3);
      g.beginPath();
      g.moveTo(0, 0);
      g.lineTo(0, -r * 0.8);
      g.moveTo(0, -r * 0.5);
      g.lineTo(-r * 0.2, -r * 0.68);
      g.moveTo(0, -r * 0.5);
      g.lineTo(r * 0.2, -r * 0.68);
      g.moveTo(0, -r * 0.25);
      g.lineTo(-r * 0.14, -r * 0.38);
      g.moveTo(0, -r * 0.25);
      g.lineTo(r * 0.14, -r * 0.38);
      g.stroke();
      g.restore();
    }
    return c;
  }
  const grad = g.createRadialGradient(r, r, 0, r, r, r);
  if (kind === "dot") {
    grad.addColorStop(0, "rgba(255,255,255,1)");
    grad.addColorStop(0.55, "rgba(255,255,255,1)");
    grad.addColorStop(1, "rgba(255,255,255,0)");
  } else if (kind === "soft") {
    grad.addColorStop(0, "rgba(255,255,255,1)");
    grad.addColorStop(0.4, "rgba(240,247,255,0.9)");
    grad.addColorStop(1, "rgba(220,235,255,0)");
  } else {
    // bokeh: big, out of focus, passing close to the camera
    grad.addColorStop(0, "rgba(235,244,255,0.9)");
    grad.addColorStop(0.5, "rgba(235,244,255,0.45)");
    grad.addColorStop(1, "rgba(235,244,255,0)");
  }
  g.fillStyle = grad;
  g.fillRect(0, 0, px, px);
  return c;
}

function makeFlake(kind: Kind, w: number, h: number, anywhere: boolean): Flake {
  const k = KINDS[kind];
  const size = rand(k.size[0], k.size[1]);
  return {
    kind,
    x: rand(0, w),
    y: anywhere ? rand(-size, h) : -size - rand(0, h * 0.2),
    size,
    speed: rand(k.speed[0], k.speed[1]),
    alpha: rand(k.alpha[0], k.alpha[1]),
    swayAmp: rand(6, kind === "dot" ? 14 : 28),
    swayFreq: rand(0.15, 0.4),
    phase: rand(0, Math.PI * 2),
    rot: rand(0, Math.PI * 2),
    rotSpeed: kind === "crystal" ? rand(-0.6, 0.6) : 0,
  };
}

function pickKind(): Kind {
  let roll = Math.random();
  for (const kind of Object.keys(KINDS) as Kind[]) {
    roll -= KINDS[kind].share;
    if (roll <= 0) return kind;
  }
  return "dot";
}

function Snowfall() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;

    const nav = navigator as Navigator & { deviceMemory?: number };
    const lowEnd = (nav.hardwareConcurrency ?? 8) <= 4 || (nav.deviceMemory ?? 8) <= 4;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const sprites = {
      dot: makeSprite("dot"),
      soft: makeSprite("soft"),
      bokeh: makeSprite("bokeh"),
      crystal: makeSprite("crystal"),
    };

    let w = 0;
    let h = 0;
    let phone = true;
    let flakes: Flake[] = [];

    const resize = () => {
      w = window.innerWidth;
      h = window.innerHeight;
      phone = w < 768;
      // Cap the canvas resolution: snow doesn't need full retina sharpness.
      const dpr = Math.min(window.devicePixelRatio || 1, phone || lowEnd ? 1.5 : 2);
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      let count = Math.round((w * h) / (phone ? 7500 : 12000));
      count = Math.min(Math.max(count, 30), phone ? 60 : 110);
      if (lowEnd) count = Math.round(count * 0.6);
      if (flakes.length > count) flakes = flakes.slice(0, count);
      while (flakes.length < count) flakes.push(makeFlake(pickKind(), w, h, true));
    };

    const draw = (t: number) => {
      ctx.clearRect(0, 0, w, h);
      for (const f of flakes) {
        const x = f.x + Math.sin(t * f.swayFreq * Math.PI * 2 + f.phase) * f.swayAmp;
        ctx.globalAlpha = f.alpha;
        if (f.rotSpeed) {
          ctx.save();
          ctx.translate(x, f.y);
          ctx.rotate(f.rot);
          ctx.drawImage(sprites[f.kind], -f.size / 2, -f.size / 2, f.size, f.size);
          ctx.restore();
        } else {
          ctx.drawImage(sprites[f.kind], x - f.size / 2, f.y - f.size / 2, f.size, f.size);
        }
      }
      ctx.globalAlpha = 1;
    };

    resize();

    if (reduced) {
      draw(0);
      const onResize = () => {
        resize();
        draw(0);
      };
      window.addEventListener("resize", onResize);
      return () => window.removeEventListener("resize", onResize);
    }

    const minFrameMs = phone || lowEnd ? 1000 / 30 : 0;
    let raf = 0;
    let last = 0;
    let lastDraw = 0;

    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      if (now - lastDraw < minFrameMs) return;
      lastDraw = now;
      // Clamp the step so flakes don't jump after a pause.
      const dt = last ? Math.min((now - last) / 1000, 0.1) : 0;
      last = now;
      for (let i = 0; i < flakes.length; i++) {
        const f = flakes[i];
        f.y += f.speed * dt;
        f.rot += f.rotSpeed * dt;
        if (f.y - f.size > h) flakes[i] = makeFlake(f.kind, w, h, false);
      }
      draw(now / 1000);
    };

    const start = () => {
      if (!raf && !document.hidden) {
        last = 0;
        raf = requestAnimationFrame(tick);
      }
    };
    const stop = () => {
      cancelAnimationFrame(raf);
      raf = 0;
    };
    const onVisibility = () => (document.hidden ? stop() : start());

    let resizeTimer = 0;
    const onResize = () => {
      window.clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(resize, 150);
    };

    start();
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("resize", onResize);
    return () => {
      stop();
      window.clearTimeout(resizeTimer);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("resize", onResize);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      className="fixed inset-0 z-[40] h-full w-full pointer-events-none"
      aria-hidden="true"
    />
  );
}

/** Mounted once in the root layout. */
export default function HolidayDecor() {
  const live = useHolidayTheme();
  const pathname = usePathname() || "/";
  if (!live || pathname.startsWith("/admin")) return null;
  return <Snowfall />;
}

/**
 * Santa hat on the "C" of the logo. Sized in em (see .holiday-hat in globals.css), so it
 * scales with the logo's font size on every screen. The parent must be `relative` and
 * carry the logo's font size.
 */
export function HolidayHat() {
  const live = useHolidayTheme();
  if (!live) return null;
  return (
    <svg viewBox="0 0 40 34" className="holiday-hat pointer-events-none absolute" aria-hidden="true">
      {/* Floppy hat: tip droops to the right with the pom-pom hanging. */}
      <path d="M4 27 C 8 12 20 4 31 8 C 35 10 36 15 34 20 C 30 15 25 14 22 17 C 20 20 21 24 22 27 Z" fill="#D7263D" />
      <path d="M31 8 C 35 10 36 15 34 20 C 33 17 31 15 29 14 C 30 12 31 10 31 8 Z" fill="#A61B2F" />
      <rect x="1" y="24" width="26" height="8" rx="4" fill="#F4F4F4" />
      <circle cx="34" cy="21" r="4" fill="#F4F4F4" />
    </svg>
  );
}
