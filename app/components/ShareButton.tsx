"use client";

import { useState } from "react";
import { Check, Share2 } from "lucide-react";
import { randomShareCode, track } from "@/app/lib/analytics/track";

/** Tag the link with a share code so visits from it can be counted. */
function taggedUrl(url: string) {
  const code = randomShareCode();
  try {
    const tagged = new URL(url, window.location.href);
    tagged.searchParams.set("s", code);
    return { code, url: tagged.toString(), path: tagged.pathname };
  } catch {
    return { code: null, url, path: "" };
  }
}

export default function ShareButton({
  url,
  title,
  className = "",
  iconOnly = false,
  productSlug,
}: {
  url: string;
  title: string;
  className?: string;
  /** Product being shared, for analytics. */
  productSlug?: string;
  /** Show a share icon instead of text. */
  iconOnly?: boolean;
}) {
  const [copied, setCopied] = useState(false);

  const share = async () => {
    const link = taggedUrl(url);
    const shared = (channel: string) => {
      if (link.code) {
        track("share_created", { code: link.code, path: link.path, channel }, { product_slug: productSlug, now: true });
      }
    };

    try {
      if (navigator.share) {
        await navigator.share({ title, url: link.url });
        shared("native");
        return;
      }
    } catch {
      // ignore cancel
    }

    try {
      await navigator.clipboard.writeText(link.url);
      shared("copy");
      setCopied(true);
      setTimeout(() => setCopied(false), 900);
    } catch {
      window.prompt("Copy link:", link.url);
      shared("copy");
    }
  };

  return (
    <button
      type="button"
      onClick={share}
      className={className}
      aria-label={iconOnly ? (copied ? "Link copied" : "Share") : undefined}
      title={iconOnly ? (copied ? "Link copied" : "Share") : undefined}
    >
      {iconOnly ? (
        copied ? <Check size={18} strokeWidth={2.6} /> : <Share2 size={18} />
      ) : copied ? (
        "Copied ✅"
      ) : (
        "Share"
      )}
    </button>
  );
}
