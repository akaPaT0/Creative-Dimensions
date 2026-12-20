"use client";

// Christmas decorations on every screen (snowfall, string lights under the
// header, a Santa hat on the logo). See AGENTS.md "Holiday theme".
//
// ON/OFF SWITCH: set `enabled` to false to remove everything at once.
// It also turns itself off by date: it only shows between `startsAt` and
// `endsAt` (Lebanon time), so it disappears after the holidays without a deploy.
//
// The check runs in the visitor's browser after the page loads, so the
// server HTML stays the same, pages stay static (no extra Vercel server time)
// and bots never see the decorations.

import { useSyncExternalStore } from "react";

export const HOLIDAY_THEME = {
  enabled: true,
  startsAt: "2026-12-01T00:00:00+02:00",
  endsAt: "2027-01-07T00:00:00+02:00",
};

export function isHolidayThemeLive(now: number = Date.now()) {
  if (!HOLIDAY_THEME.enabled) return false;
  return now >= Date.parse(HOLIDAY_THEME.startsAt) && now < Date.parse(HOLIDAY_THEME.endsAt);
}

const noop = () => () => {};

/** False on the server and during hydration; true in the browser while the theme is live. */
export function useHolidayTheme() {
  return useSyncExternalStore(noop, () => isHolidayThemeLive(), () => false);
}
