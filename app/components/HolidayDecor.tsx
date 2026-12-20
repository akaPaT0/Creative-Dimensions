"use client";

// Christmas decorations, controlled by app/lib/holiday-theme.ts (on/off switch + dates).
// See AGENTS.md "Holiday theme".
//
// - Snowfall in depth layers: far (tiny, dim, slow), mid, near (big soft bokeh flakes) and a
//   few crystal snowflakes that turn slowly. Each flake falls and sways on its own.
// - Sits BEHIND the page content (z-index -9, just above Background's -10), so it never
//   covers text, buttons, the mobile Filter button or the music player, and never catches
//   taps (pointer-events: none).
// - CSS-only animation of transform (GPU). About half the flakes on phones.
// - prefers-reduced-motion: flakes stay still (see globals.css).
// - Rendered only in the browser after load: server HTML unchanged, no server work.

import { useState } from "react";
import { usePathname } from "next/navigation";
import { useHolidayTheme } from "@/app/lib/holiday-theme";

type Layer = "far" | "mid" | "near" | "crystal";

type Flake = {
  layer: Layer;
  left: string;
  size: number;
  fall: number;
  fallDelay: string;
  sway: string;
  swayAmount: string;
  opacity: number;
  rest: number;
};

type LayerConfig = {
  desktop: number;
  phone: number;
  size: [number, number];
  fall: [number, number];
  opacity: [number, number];
};

const LAYERS: Record<Layer, LayerConfig> = {
  far: { desktop: 36, phone: 18, size: [1.5, 3], fall: [22, 32], opacity: [0.25, 0.5] },
  mid: { desktop: 20, phone: 10, size: [3, 5], fall: [14, 20], opacity: [0.45, 0.75] },
  near: { desktop: 7, phone: 4, size: [10, 18], fall: [9, 13], opacity: [0.16, 0.3] },
  crystal: { desktop: 6, phone: 3, size: [12, 20], fall: [12, 18], opacity: [0.45, 0.7] },
};

const rand = (min: number, max: number) => min + Math.random() * (max - min);

function makeFlakes(desktop: boolean): Flake[] {
  return (Object.keys(LAYERS) as Layer[]).flatMap((layer) => {
    const cfg = LAYERS[layer];
    const count = desktop ? cfg.desktop : cfg.phone;
    return Array.from({ length: count }).map(() => {
      const fall = rand(cfg.fall[0], cfg.fall[1]);
      return {
        layer,
        left: `${rand(0, 100).toFixed(1)}%`,
        size: Number(rand(cfg.size[0], cfg.size[1]).toFixed(1)),
        fall,
        // Negative delay: the screen is already full of snow when the page opens.
        fallDelay: `-${rand(0, fall).toFixed(1)}s`,
        sway: `${rand(3, 7).toFixed(1)}s`,
        swayAmount: `${Math.round(rand(8, layer === "far" ? 16 : 34))}px`,
        opacity: Number(rand(cfg.opacity[0], cfg.opacity[1]).toFixed(2)),
        // Where the flake rests (in % of the screen height) when motion is reduced.
        rest: Math.round(rand(2, 95)),
      };
    });
  });
}

const ARM = "M12 12 V2 M12 5.5 L9.6 3.4 M12 5.5 L14.4 3.4 M12 8.6 L10.2 7 M12 8.6 L13.8 7";

function Crystal() {
  // Six-armed snowflake.
  return (
    <svg viewBox="0 0 24 24" className="h-full w-full" fill="none" stroke="#ffffff" strokeWidth="1.1" strokeLinecap="round">
      {[0, 60, 120, 180, 240, 300].map((deg) => (
        <path key={deg} d={ARM} transform={`rotate(${deg} 12 12)`} />
      ))}
    </svg>
  );
}

function Snowfall() {
  const [flakes] = useState(() => makeFlakes(window.matchMedia("(min-width: 640px)").matches));

  return (
    <div className="fixed inset-0 z-[-9] overflow-hidden pointer-events-none" aria-hidden="true">
      {/* Cold winter light from the top, under the snow. */}
      <div className="holiday-frost absolute inset-x-0 top-0 h-[55vh]" />
      {flakes.map((f, i) => (
        <span
          key={i}
          className="holiday-fall"
          style={
            {
              left: f.left,
              animationDuration: `${f.fall.toFixed(1)}s`,
              animationDelay: f.fallDelay,
              "--rest": f.rest,
            } as React.CSSProperties
          }
        >
          <span
            className={`holiday-flake holiday-flake-${f.layer}`}
            style={
              {
                width: `${f.size}px`,
                height: `${f.size}px`,
                opacity: f.opacity,
                animationDuration:
                  f.layer === "crystal" ? `${f.sway}, ${(f.fall * 1.6).toFixed(1)}s` : f.sway,
                "--sway": f.swayAmount,
              } as React.CSSProperties
            }
          >
            {f.layer === "crystal" ? <Crystal /> : null}
          </span>
        </span>
      ))}
    </div>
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
    <svg viewBox="0 0 40 32" className="holiday-hat pointer-events-none absolute" aria-hidden="true">
      <path d="M5 24 Q 12 7 25 4 Q 31 11 33 24 Z" fill="#D7263D" />
      <path d="M25 4 Q 31 11 33 24 L 27 24 Q 27 13 25 4 Z" fill="#A61B2F" />
      <rect x="1" y="21" width="35" height="8" rx="4" fill="#F4F4F4" />
      <circle cx="25" cy="5" r="4" fill="#F4F4F4" />
    </svg>
  );
}
