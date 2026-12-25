"use client";

import type { ReactNode } from "react";
import { ImagePlus, MessageCircle } from "lucide-react";
import { openCustomRequest } from "@/app/components/CustomRequestModal";
import { track } from "@/app/lib/analytics/track";
import type { Piece } from "./pieces";

// The customer always gets both ways to order (owner's choice, Dec 2026): the site's
// own order form with photo upload, or a plain WhatsApp chat. Keep both, on every piece.

const PAGE_URL = "https://creativedimensionslb.com/custom";
const WHATSAPP_NUMBER = "96170304007";

export const VIEW_PHOTO_EVENT = "cd:custom-view-photo";

function whatsAppUrl(piece?: Piece) {
  const text = piece
    ? `Hi Creative Dimensions! I'd like a custom piece like "${piece.title}": ${PAGE_URL}#${piece.slug}`
    : "Hi Creative Dimensions! I'd like a custom print. Here's my idea:";
  return `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(text)}`;
}

export function OrderButtons({
  piece,
  size = "md",
  dark = false,
  onOrder,
  className = "",
}: {
  piece?: Piece;
  size?: "md" | "lg";
  /** For the dark photo viewer. */
  dark?: boolean;
  /** Runs before the form opens (the photo viewer closes itself). */
  onOrder?: () => void;
  className?: string;
}) {
  const shape = `inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-full font-semibold transition active:scale-[0.98] ${
    size === "lg" ? "px-5 py-3.5 text-[15px] sm:px-7 sm:py-4 sm:text-base" : "px-5 py-3 text-sm"
  }`;
  return (
    <div className={`flex flex-wrap gap-2.5 ${className}`}>
      <button
        type="button"
        onClick={() => {
          onOrder?.();
          openCustomRequest({
            productName: piece?.title ?? "Custom Order",
            productUrl: piece ? `${PAGE_URL}#${piece.slug}` : PAGE_URL,
            projectType: piece?.projectType,
          });
        }}
        aria-label={piece ? `Order a piece like ${piece.title} with the order form` : undefined}
        className={`${shape} ${
          dark ? "bg-[#FF8B64] text-[#17110D] hover:bg-[#ffa282]" : "bg-[#17110D] text-[#F6E9DD] hover:bg-[#3A2A20]"
        }`}
      >
        <ImagePlus size={size === "lg" ? 19 : 17} aria-hidden="true" />
        {piece ? "Order yours" : "Upload your photo"}
      </button>
      <a
        href={whatsAppUrl(piece)}
        target="_blank"
        rel="noopener noreferrer"
        onClick={() => track("contact_click", { channel: "whatsapp", context: "custom_page" }, { now: true })}
        aria-label={piece ? `Ask about ${piece.title} on WhatsApp` : undefined}
        className={`${shape} ${
          dark || size === "lg"
            ? "bg-[#25D366] text-[#0B2A17] hover:bg-[#3ee07a]"
            : "text-[#0E5A2C] ring-1 ring-inset ring-[#0E5A2C]/45 hover:bg-[#0E5A2C] hover:text-white"
        }`}
      >
        <MessageCircle size={size === "lg" ? 19 : 17} aria-hidden="true" />
        WhatsApp
      </a>
    </div>
  );
}

export function PhotoButton({
  slug,
  n,
  label,
  className = "",
  children,
}: {
  slug: string;
  n: number;
  label: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={() => window.dispatchEvent(new CustomEvent(VIEW_PHOTO_EVENT, { detail: { slug, n } }))}
      className={`group relative block aspect-[4/5] w-full cursor-zoom-in overflow-hidden rounded-md bg-[#D9BDA5] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B4410E] ${className}`}
    >
      {children}
    </button>
  );
}
