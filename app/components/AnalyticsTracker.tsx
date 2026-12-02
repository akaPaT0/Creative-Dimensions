"use client";

import { Suspense, useEffect, useRef } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { SHARE_CODE } from "@/app/lib/analytics/attribution";
import { isUntrackedPath, track } from "@/app/lib/analytics/track";
import { UUID } from "@/app/lib/notify/contract";

function contactChannel(url: URL) {
  if (url.protocol === "tel:") return "phone";
  if (url.protocol === "mailto:") return "email";
  const host = url.hostname.replace(/^www\./, "");
  if (host === "wa.me" || host.endsWith("whatsapp.com")) return "whatsapp";
  if (host === "instagram.com" || host === "ig.me") return "instagram";
  return null;
}

function PageViews() {
  const pathname = usePathname();
  const search = useSearchParams().toString();
  const lastViewAt = useRef<number | null>(null);

  useEffect(() => {
    if (!pathname || isUntrackedPath(pathname)) return;
    const now = Date.now();
    const msOnPrevious = lastViewAt.current === null ? null : now - lastViewAt.current;
    lastViewAt.current = now;
    // Give the App Router a moment to update the document title.
    const timer = window.setTimeout(() => {
      track("page_view", { title: document.title, ms_on_previous: msOnPrevious });
      const params = new URLSearchParams(search);
      const code = params.get("s")?.trim().toLowerCase() ?? "";
      if (SHARE_CODE.test(code)) {
        const key = `cd_share_opened:${code}`;
        let seen = false;
        try {
          seen = sessionStorage.getItem(key) === "1";
          sessionStorage.setItem(key, "1");
        } catch {
          // Count it.
        }
        if (!seen) track("share_open", { code }, { now: true });
      }
      const id = params.get("n")?.toLowerCase() ?? "";
      if (UUID.test(id)) {
        const key = `cd_notification_opened:${id}`;
        let seen = false;
        try {
          seen = sessionStorage.getItem(key) === "1";
          sessionStorage.setItem(key, "1");
        } catch {
          // Count it when session storage is unavailable.
        }
        if (!seen) track("notification_open", { notification_id: id }, { now: true });
      }
    }, 150);
    return () => window.clearTimeout(timer);
  }, [pathname, search]);

  return null;
}

/** Records page views, contact taps and outbound links for first-party analytics. */
export default function AnalyticsTracker() {
  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      const target = event.target instanceof Element ? event.target.closest("a[href]") : null;
      if (!target) return;
      let url: URL;
      try {
        url = new URL((target as HTMLAnchorElement).href, location.href);
      } catch {
        return;
      }
      const channel = contactChannel(url);
      if (channel) {
        track("contact_click", { channel }, { now: true });
      } else if (/^https?:$/.test(url.protocol) && url.hostname !== location.hostname) {
        track("outbound_click", { url: `${url.origin}${url.pathname}`.slice(0, 200) }, { now: true });
      }
    };
    document.addEventListener("click", onClick, { capture: true });
    return () => document.removeEventListener("click", onClick, { capture: true });
  }, []);

  return (
    <Suspense fallback={null}>
      <PageViews />
    </Suspense>
  );
}
