"use client";

import type { ReactNode } from "react";
import { ArrowUpRight, ImagePlus, MessageCircle } from "lucide-react";
import { openCustomRequest } from "@/app/components/CustomRequestModal";
import { track } from "@/app/lib/analytics/track";

// The /custom page offers both ways to order (owner's choice, Dec 2026):
// the site's own custom request form (photo upload, opened through the Navbar's
// CustomRequestModal) or a plain WhatsApp chat. Keep both.

export const CUSTOM_PAGE_URL = "https://creativedimensionslb.com/custom";
const WHATSAPP_NUMBER = "96170304007";
const WHATSAPP_TEXT = "Hi Creative Dimensions! I'd like a custom print. Here's my idea:";

export function startCustomOrder(projectType?: string) {
  openCustomRequest({ productName: "Custom Order", productUrl: CUSTOM_PAGE_URL, projectType });
}

export function openWhatsAppChat() {
  track("contact_click", { channel: "whatsapp", context: "custom_page" }, { now: true });
}

export const WHATSAPP_URL = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(WHATSAPP_TEXT)}`;

type Tone = "light" | "dark";

/** The two order buttons, side by side. `tone` is the background they sit on. */
export function OrderButtons({ tone = "dark", className = "" }: { tone?: Tone; className?: string }) {
  const primary =
    tone === "light"
      ? "bg-[#17110D] text-[#F4E7DA] hover:bg-[#2A201A]"
      : "bg-[#FF8B64] text-[#0D0D0D] hover:bg-[#ffa282]";
  return (
    <div className={`flex flex-col gap-3 sm:flex-row ${className}`}>
      <button
        type="button"
        onClick={() => startCustomOrder()}
        className={`inline-flex items-center justify-center gap-2 rounded-2xl px-7 py-4 text-base font-bold shadow-lg transition active:scale-[0.98] ${primary}`}
      >
        <ImagePlus size={19} aria-hidden="true" />
        Start your order
      </button>
      <a
        href={WHATSAPP_URL}
        target="_blank"
        rel="noopener noreferrer"
        onClick={openWhatsAppChat}
        className="inline-flex items-center justify-center gap-2 rounded-2xl bg-[#25D366] px-7 py-4 text-base font-bold text-[#0B2A17] shadow-lg transition hover:bg-[#3ee07a] active:scale-[0.98]"
      >
        <MessageCircle size={19} aria-hidden="true" />
        Order on WhatsApp
      </a>
    </div>
  );
}

/** A tile in "What people order": opens the form with that kind of project picked. */
export function TileButton({
  projectType,
  label,
  children,
  className = "",
}: {
  projectType: string;
  label: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={() => startCustomOrder(projectType)}
      className={`group relative block w-full overflow-hidden text-left ${className}`}
    >
      {children}
      <span className="absolute right-4 top-4 flex h-9 w-9 items-center justify-center rounded-full bg-black/45 text-white opacity-80 backdrop-blur transition group-hover:bg-[#FF8B64] group-hover:text-[#0D0D0D] group-hover:opacity-100">
        <ArrowUpRight size={17} aria-hidden="true" />
      </span>
    </button>
  );
}

/** Single button used inside the "two ways" cards. */
export function FormButton() {
  return (
    <button
      type="button"
      onClick={() => startCustomOrder()}
      className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-[#FF8B64] px-6 py-3.5 text-sm font-bold text-[#0D0D0D] transition hover:bg-[#ffa282] active:scale-[0.98] sm:text-base"
    >
      <ImagePlus size={18} aria-hidden="true" />
      Start your order
    </button>
  );
}

export function WhatsAppButton() {
  return (
    <a
      href={WHATSAPP_URL}
      target="_blank"
      rel="noopener noreferrer"
      onClick={openWhatsAppChat}
      className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-[#25D366] px-6 py-3.5 text-sm font-bold text-[#0B2A17] transition hover:bg-[#3ee07a] active:scale-[0.98] sm:text-base"
    >
      <MessageCircle size={18} aria-hidden="true" />
      Open WhatsApp
    </a>
  );
}
