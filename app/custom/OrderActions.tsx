"use client";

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
  compact = false,
  onOrder,
  className = "",
}: {
  piece?: Piece;
  /** For cards: on phones the WhatsApp button shows only its icon. */
  compact?: boolean;
  /** Runs before the form opens (the photo viewer closes itself). */
  onOrder?: () => void;
  className?: string;
}) {
  const shape = `inline-flex items-center justify-center gap-2 whitespace-nowrap font-bold transition active:scale-[0.98] ${
    compact ? "h-11 rounded-xl text-[11px] tracking-tight min-[360px]:text-[13px] min-[360px]:tracking-normal sm:text-sm" : "rounded-2xl px-5 py-3.5 text-[15px] sm:px-7 sm:text-base"
  }`;
  return (
    <div className={`flex gap-2 sm:gap-2.5 ${compact ? "" : "flex-col sm:flex-row"} ${className}`}>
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
        aria-label={piece ? `Order yours: a piece like ${piece.title}, with the order form` : undefined}
        className={`${shape} bg-[#FF8B64] text-[#0D0D0D] hover:bg-[#ffa282] ${compact ? "min-w-0 flex-1 px-0.5 sm:px-3" : ""}`}
      >
        <ImagePlus size={compact ? 16 : 18} aria-hidden="true" className={`shrink-0 ${compact ? "hidden sm:block" : ""}`} />
        {piece ? "Order yours" : "Upload your photo"}
      </button>
      <a
        href={whatsAppUrl(piece)}
        target="_blank"
        rel="noopener noreferrer"
        onClick={() => track("contact_click", { channel: "whatsapp", context: "custom_page" }, { now: true })}
        aria-label={piece ? `WhatsApp: ask about ${piece.title}` : undefined}
        className={`${shape} bg-[#25D366] text-[#0B2A17] hover:bg-[#3ee07a] ${compact ? "w-10 shrink-0 min-[360px]:w-11 xl:w-auto xl:px-3.5" : ""}`}
      >
        <MessageCircle size={18} aria-hidden="true" className="shrink-0" />
        <span className={compact ? "hidden xl:inline" : ""}>WhatsApp</span>
      </a>
    </div>
  );
}
