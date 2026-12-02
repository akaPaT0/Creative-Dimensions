"use client";

import { useEffect } from "react";
import { flush, setCurrentProduct, track } from "@/app/lib/analytics/track";

/**
 * Records a product view and, when the customer leaves, how many seconds the
 * page was actually on screen.
 */
export default function ProductViewTracker({
  id,
  slug,
  category,
  name,
  priceUSD,
}: {
  id: string;
  slug: string;
  category: string;
  name: string;
  priceUSD: number | null;
}) {
  useEffect(() => {
    setCurrentProduct({ id, slug, category, name, priceUSD });
    // After a client-side navigation the address already shows the next page.
    const productPath = location.pathname;
    track("product_view", { slug, name, price_usd: priceUSD ?? undefined, product_id: id }, { product_slug: slug, category });

    let visibleMs = 0;
    let shownAt: number | null = document.visibilityState === "visible" ? Date.now() : null;
    let sent = false;

    const sendTime = (beacon: boolean) => {
      if (sent) return;
      if (shownAt !== null) visibleMs += Date.now() - shownAt;
      shownAt = null;
      const seconds = Math.round(visibleMs / 1000);
      if (seconds < 1) return;
      sent = true;
      track("product_time", { slug, seconds, product_id: id }, { product_slug: slug, category, path: productPath });
      if (beacon) flush(true);
    };
    const onVisibility = () => {
      if (document.visibilityState === "visible") {
        if (shownAt === null) shownAt = Date.now();
      } else if (shownAt !== null) {
        visibleMs += Date.now() - shownAt;
        shownAt = null;
      }
    };
    const onPageHide = () => sendTime(true);

    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", onPageHide);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", onPageHide);
      sendTime(false);
      setCurrentProduct(null);
    };
  }, [id, slug, category, name, priceUSD]);

  return null;
}
