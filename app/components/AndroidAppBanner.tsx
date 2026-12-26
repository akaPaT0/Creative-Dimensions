"use client";

// Android "get the app, 20% off" card. See AGENTS.md "App-only discount".
//
// Rules (keep them):
// - Shown only while APP_PROMO.enabled (app/lib/app-promo.ts) and only on Android phones and
//   tablets, including when the site is opened inside WhatsApp, Instagram, Facebook or TikTok
//   (the owner asked for WhatsApp in particular). Never on iPhone (no iPhone app) or desktop.
// - Runs only in the visitor's browser after the page loads. The server HTML is unchanged, so
//   pages stay static (free plan) and crawlers and AI bots never see or get blocked by it.
// - Sits at the TOP, just under the header (z-[45], like the iPhone banner, which never shows
//   on the same phone). Never at the bottom: the mobile Filter button and filter sheet,
//   back-to-top and the music player live there.
// - Closing it is remembered in localStorage for DISMISS_DAYS. Hidden on checkout, sign-in,
//   admin and other pages where it would get in the way.
// - The button is a plain https Play Store link: Android hands it to the Play Store app, and
//   inside in-app browsers it opens Google Play's page, whose Install button does the same.

import { usePathname } from "next/navigation";
import { useEffect, useState, useSyncExternalStore } from "react";
import { X } from "lucide-react";
import { APP_PROMO } from "@/app/lib/app-promo";

const DISMISSED_AT = "cd_android_app_promo_dismissed_at";
const DISMISS_DAYS = 7;
const SHOW_AFTER_MS = 2500;
const HIDDEN_PATHS = [
  "/admin", "/checkout", "/sign-in", "/sign-up", "/auth",
  "/reset-password", "/invoice", "/delete-account",
];

const noop = () => () => {};

function isAndroidBrowser() {
  if (!/Android/i.test(navigator.userAgent)) return false;
  // Already installed as a home-screen web app: it's still the website, but don't nag inside it.
  return !matchMedia("(display-mode: standalone)").matches;
}

function recentlyDismissed() {
  try {
    const at = Number(localStorage.getItem(DISMISSED_AT));
    return Number.isFinite(at) && at > 0 && Date.now() - at < DISMISS_DAYS * 24 * 60 * 60 * 1000;
  } catch {
    return true; // storage blocked: don't nag on every page
  }
}

export default function AndroidAppBanner() {
  const pathname = usePathname() || "/";
  const eligible = useSyncExternalStore(
    noop,
    () => APP_PROMO.enabled && isAndroidBrowser() && !recentlyDismissed(),
    () => false,
  );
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
      role="dialog"
      data-app-banner
      aria-label={`Get the Creative Dimensions app for ${APP_PROMO.percent}% off`}
      className="fixed inset-x-3 top-[calc(env(safe-area-inset-top)+4.5rem)] z-[45] mx-auto max-w-md lg:top-24 rounded-2xl border border-white/15 bg-[#161619]/95 p-4 text-white shadow-[0_12px_32px_rgba(0,0,0,0.55)] backdrop-blur-md"
    >
      <div className="flex items-start gap-3">
        {/* eslint-disable-next-line @next/next/no-img-element -- small static icon, no optimizer (free plan) */}
        <img src="/icons/icon-192.png" alt="" width={44} height={44} className="h-11 w-11 shrink-0 rounded-xl" />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold">
            <span className="text-[#FF8B64]">{APP_PROMO.percent}% off</span> every order in our app
          </p>
          <p className="mt-1 text-[13px] leading-relaxed text-white/75">
            Order from the Creative Dimensions Android app and the discount is applied at checkout.
          </p>
          <a
            href={APP_PROMO.playStoreUrl}
            target="_blank"
            rel="noopener"
            onClick={dismiss}
            className="mt-3 inline-flex items-center rounded-full bg-[#FF8B64] px-4 py-2 text-[13px] font-semibold text-black hover:bg-[#ff9d7c]"
          >
            Get it on Google Play
          </a>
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
