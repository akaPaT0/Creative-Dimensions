"use client";

// iPhone/iPad "add to home screen" banner.
// iPhone never shows an install prompt for websites (only Android does), so iPhone customers
// don't know the shop can be used as an app. This banner tells them the two Safari steps:
// Share, then Add to Home Screen. It is the free alternative to an App Store app (see AGENTS.md).
//
// Rules (keep them, see AGENTS.md "iPhone customers use the website as an app"):
// - Shown only in Safari on iPhone/iPad, never when the shop is already opened from the home
//   screen, never in other browsers or in-app browsers (Instagram, Facebook, TikTok...).
// - Runs only in the visitor's browser after the page loads. The server HTML is unchanged, so
//   pages stay static (free plan) and crawlers and AI bots never see or get blocked by it.
// - Closing it is remembered in localStorage for DISMISS_DAYS.
// - Hidden on pages where it would get in the way of buying or signing in.
// - Sits at the TOP, just under the header (z-[45], below the header's z-50 so the mobile menu
//   covers it). Never at the bottom: the shop's mobile Filter button and filter sheet, the
//   back-to-top button and the music player all live at the bottom of the screen.

import { usePathname } from "next/navigation";
import { useEffect, useState, useSyncExternalStore } from "react";
import { Share, SquarePlus, X } from "lucide-react";

const DISMISSED_AT = "cd_ios_install_dismissed_at";
const DISMISS_DAYS = 30;
const SHOW_AFTER_MS = 2500;
const HIDDEN_PATHS = [
  "/admin", "/cart", "/checkout", "/sign-in", "/sign-up", "/auth",
  "/reset-password", "/invoice", "/delete-account",
];

const noop = () => () => {};

function isIosSafariInBrowser() {
  const ua = navigator.userAgent;
  const iOS = /iPhone|iPad|iPod/.test(ua)
    || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  if (!iOS) return false;
  // Must be real Safari: Safari's user agent has both "Version/" and "Safari/". In-app web views
  // often have neither, and Chrome/Firefox/Edge on iPhone have no "Version/".
  if (!/Version\/[\d.]+/.test(ua) || !/Safari\//.test(ua)) return false;
  // Other browsers and in-app browsers on iPhone have different (or no) Add to Home Screen steps.
  if (/CriOS|FxiOS|EdgiOS|OPiOS|DuckDuckGo|YaBrowser|FBAN|FBAV|Instagram|Line\/|GSA\/|Snapchat|TikTok|musical_ly|BytedanceWebview|Twitter|Pinterest/i.test(ua)) {
    return false;
  }
  const standalone = matchMedia("(display-mode: standalone)").matches
    || (navigator as Navigator & { standalone?: boolean }).standalone === true;
  return !standalone;
}

function recentlyDismissed() {
  try {
    const at = Number(localStorage.getItem(DISMISSED_AT));
    return Number.isFinite(at) && at > 0 && Date.now() - at < DISMISS_DAYS * 24 * 60 * 60 * 1000;
  } catch {
    return true; // storage blocked: don't nag on every page
  }
}

export default function IosInstallBanner() {
  const pathname = usePathname() || "/";
  const eligible = useSyncExternalStore(noop, () => isIosSafariInBrowser() && !recentlyDismissed(), () => false);
  const [ready, setReady] = useState(false);
  const [closed, setClosed] = useState(false);

  useEffect(() => {
    if (!eligible) return;
    const timer = window.setTimeout(() => setReady(true), SHOW_AFTER_MS);
    return () => window.clearTimeout(timer);
  }, [eligible]);

  const hiddenHere = HIDDEN_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`));
  if (!eligible || !ready || closed || hiddenHere) return null;

  const dismiss = () => {
    try {
      localStorage.setItem(DISMISSED_AT, String(Date.now()));
    } catch {
      // ignore: it still closes for this visit
    }
    setClosed(true);
  };

  return (
    <div
      data-app-banner role="dialog"
      aria-label="Add Creative Dimensions to your home screen"
      className="fixed inset-x-3 top-[calc(env(safe-area-inset-top)+4.5rem)] z-[45] mx-auto max-w-md lg:top-24 rounded-2xl border border-white/15 bg-[#161619]/95 p-4 text-white shadow-[0_12px_32px_rgba(0,0,0,0.55)] backdrop-blur-md"
    >
      <div className="flex items-start gap-3">
        {/* eslint-disable-next-line @next/next/no-img-element -- small static icon, no optimizer (free plan) */}
        <img src="/apple-touch-icon.png" alt="" width={44} height={44} className="h-11 w-11 shrink-0 rounded-xl" />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold">Get the Creative Dimensions app</p>
          <p className="mt-1 text-[13px] leading-relaxed text-white/75">
            Tap{" "}
            <Share size={15} aria-hidden="true" className="inline -mt-0.5 text-[#FF8B64]" />{" "}
            <span className="font-semibold text-white">Share</span>, then{" "}
            <SquarePlus size={15} aria-hidden="true" className="inline -mt-0.5 text-[#FF8B64]" />{" "}
            <span className="font-semibold text-white">Add to Home Screen</span>.
          </p>
        </div>
        <button
          type="button"
          onClick={dismiss}
          aria-label="Close"
          className="-mr-1 -mt-1 rounded-lg p-1.5 text-white/55 hover:bg-white/10 hover:text-white"
        >
          <X size={18} aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
