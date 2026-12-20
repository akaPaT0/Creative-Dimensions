"use client";

// Christmas decorations, controlled by app/lib/holiday-theme.ts (on/off switch + dates).
// See AGENTS.md "Holiday theme".
//
// - Snowfall sits BEHIND the page content (z-index -9, just above Background's -10), so it
//   never covers text, buttons, the mobile Filter button or the music player, and never
//   catches taps (pointer-events: none).
// - CSS-only animation of transform/opacity (GPU), fewer flakes on phones.
// - prefers-reduced-motion: flakes stay still (see globals.css).
// - Rendered only in the browser after load: server HTML unchanged, no server work.

import { useState } from "react";
import { usePathname } from "next/navigation";
import { useHolidayTheme } from "@/app/lib/holiday-theme";

type Flake = {
  left: string;
  size: number;
  delay: string;
  duration: string;
  drift: string;
  opacity: number;
  rest: number;
};

function makeFlakes(count: number): Flake[] {
  return Array.from({ length: count }).map(() => ({
    left: `${(Math.random() * 100).toFixed(1)}%`,
    size: Math.round(2 + Math.random() * 4),
    delay: `-${(Math.random() * 18).toFixed(1)}s`,
    duration: `${(11 + Math.random() * 10).toFixed(1)}s`,
    drift: `${Math.round(Math.random() * 60 - 30)}px`,
    opacity: Number((0.35 + Math.random() * 0.5).toFixed(2)),
    // Where the flake rests (in % of the screen height) when motion is reduced.
    rest: Math.round(Math.random() * 95),
  }));
}

function Snowfall() {
  const [flakes] = useState(() => {
    const desktop = window.matchMedia("(min-width: 640px)").matches;
    return makeFlakes(desktop ? 42 : 20);
  });

  return (
    <div className="holiday-snow fixed inset-0 z-[-9] overflow-hidden pointer-events-none" aria-hidden="true">
      {flakes.map((f, i) => (
        <span
          key={i}
          className="holiday-flake"
          style={
            {
              left: f.left,
              width: `${f.size}px`,
              height: `${f.size}px`,
              opacity: f.opacity,
              animationDelay: f.delay,
              animationDuration: f.duration,
              "--drift": f.drift,
              "--rest": f.rest,
            } as React.CSSProperties
          }
        />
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

const BULB_COLORS = ["#E5484D", "#F5C451", "#3FB950", "#3BC7C4", "#FF8B64"];

/** A string of small twinkling lights hanging from the bottom edge of the header. */
export function HolidayLights({ count = 24 }: { count?: number }) {
  const live = useHolidayTheme();
  if (!live) return null;
  return (
    <div
      className="holiday-lights pointer-events-none absolute inset-x-0 top-full h-3 flex justify-between px-3"
      aria-hidden="true"
    >
      {Array.from({ length: count }).map((_, i) => {
        const color = BULB_COLORS[i % BULB_COLORS.length];
        return (
          <span
            key={i}
            className="holiday-bulb"
            style={
              {
                "--bulb": color,
                animationDelay: `${((i * 0.37) % 2.4).toFixed(2)}s`,
              } as React.CSSProperties
            }
          />
        );
      })}
    </div>
  );
}

/** Small Santa hat that sits on the first letter of the logo. Parent must be `relative`. */
export function HolidayHat({ className = "" }: { className?: string }) {
  const live = useHolidayTheme();
  if (!live) return null;
  return (
    <svg
      viewBox="0 0 40 32"
      className={`pointer-events-none absolute ${className}`}
      aria-hidden="true"
    >
      <path d="M4 25 C8 10 18 3 30 6 C34 7 36 12 35 16 C30 12 24 12 20 15 C16 18 14 22 14 25 Z" fill="#D7263D" />
      <path d="M30 6 C34 7 36 12 35 16 C33 14 31 13 29 13 Z" fill="#A61B2F" />
      <rect x="1" y="23" width="17" height="7" rx="3.5" fill="#F4F4F4" />
      <circle cx="35.5" cy="17.5" r="3.6" fill="#F4F4F4" />
    </svg>
  );
}
