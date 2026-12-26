"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { OrderButtons, VIEW_PHOTO_EVENT } from "./OrderActions";
import Photo from "./Photo";
import { ALL_PIECES, COLLECTIONS, photoAlt, type Piece } from "./pieces";

const FIRST_SHOWN = 8;

// "All" opens with the owner's best piece (his choice, Dec 2026), then a mix: the first piece of every category,
// then the second, and so on. Keep the app the same: android CustomPrints.kt.
const FIRST_PIECE = "game-diorama";
const MIXED = Array.from({ length: Math.max(...COLLECTIONS.map((c) => c.pieces.length)) }, (_, row) =>
  COLLECTIONS.flatMap((c) => c.pieces[row]?.slug ?? [])
).flat();
const place = (slug: string) => (slug === FIRST_PIECE ? -1 : MIXED.indexOf(slug));
const PIECES = [...ALL_PIECES].sort((a, b) => place(a.slug) - place(b.slug));

const TABS = [{ id: "all", tab: "All" }, ...COLLECTIONS];

function PieceCard({ piece, hidden }: { piece: Piece; hidden: boolean }) {
  const track = useRef<HTMLDivElement>(null);
  const [current, setCurrent] = useState(0);
  const many = piece.photos > 1;

  const go = (to: number) => {
    const el = track.current;
    el?.scrollTo({ left: to * el.clientWidth, behavior: "smooth" });
  };
  const arrow =
    "absolute top-1/2 hidden -translate-y-1/2 rounded-full bg-black/55 p-2 text-white opacity-0 transition hover:bg-black/80 focus-visible:opacity-100 group-hover:opacity-100 disabled:!opacity-0 [@media(hover:hover)]:block";

  return (
    <article
      id={piece.slug}
      hidden={hidden}
      className={`group scroll-mt-36 flex-col rounded-2xl border border-white/10 bg-[#161619]/90 p-2 shadow-md transition-colors hover:border-[#FF8B64]/40 sm:p-3 ${
        hidden ? "hidden" : "flex"
      }`}
    >
      <div className="relative overflow-hidden rounded-xl">
        <div
          ref={track}
          onScroll={(e) => setCurrent(Math.round(e.currentTarget.scrollLeft / Math.max(1, e.currentTarget.clientWidth)))}
          className="flex snap-x snap-mandatory overflow-x-auto overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {Array.from({ length: piece.photos }, (_, i) => (
            <button
              key={i}
              type="button"
              aria-label={`Enlarge photo ${i + 1} of ${piece.title}`}
              onClick={() =>
                window.dispatchEvent(new CustomEvent(VIEW_PHOTO_EVENT, { detail: { slug: piece.slug, n: i + 1 } }))
              }
              className="aspect-[4/5] w-full shrink-0 cursor-zoom-in snap-center snap-always bg-black/40 focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-[#FF8B64]"
            >
              <Photo
                slug={piece.slug}
                n={i + 1}
                alt={photoAlt(piece, i + 1)}
                sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 300px"
                className="h-full w-full object-cover"
              />
            </button>
          ))}
        </div>
        {many && (
          <>
            <button type="button" aria-label="Previous photo" disabled={current === 0} onClick={() => go(current - 1)} className={`${arrow} left-2`}>
              <ChevronLeft size={18} aria-hidden="true" />
            </button>
            <button type="button" aria-label="Next photo" disabled={current === piece.photos - 1} onClick={() => go(current + 1)} className={`${arrow} right-2`}>
              <ChevronRight size={18} aria-hidden="true" />
            </button>
            <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-2 flex justify-center">
              <span className="flex gap-1.5 rounded-full bg-black/45 px-2 py-1.5">
                {Array.from({ length: piece.photos }, (_, i) => (
                  <span key={i} className={`h-1.5 w-1.5 rounded-full ${i === current ? "bg-[#FF8B64]" : "bg-white/60"}`} />
                ))}
              </span>
            </div>
          </>
        )}
      </div>
      <div className="flex flex-1 flex-col px-0.5 pt-2.5 sm:px-1">
        <h3 className="text-sm font-semibold leading-tight text-white sm:text-base">{piece.title}</h3>
        <p className="mt-1 hidden text-sm leading-snug text-white/60 sm:block">{piece.text}</p>
        <OrderButtons piece={piece} compact className="mt-auto pt-3" />
      </div>
    </article>
  );
}

/** Category tabs and the cards. Every card is in the HTML; tabs only hide or show them. */
export default function PieceBrowser() {
  const top = useRef<HTMLDivElement>(null);
  const [tab, setTab] = useState("all");
  const [showAll, setShowAll] = useState(false);

  // Links can open a tab (/custom#cars) or a piece (/custom#pickup-truck).
  useEffect(() => {
    const open = () => {
      const id = decodeURIComponent(window.location.hash.slice(1));
      if (!id) return;
      if (COLLECTIONS.some((c) => c.id === id)) {
        setTab(id);
        top.current?.scrollIntoView();
      } else if (ALL_PIECES.some((p) => p.slug === id)) {
        setTab("all");
        setShowAll(true);
        window.setTimeout(() => document.getElementById(id)?.scrollIntoView(), 50);
      }
    };
    const timer = window.setTimeout(open, 0);
    window.addEventListener("hashchange", open);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("hashchange", open);
    };
  }, []);

  const pick = (id: string) => {
    setTab(id);
    window.history.replaceState(null, "", id === "all" ? window.location.pathname + window.location.search : `#${id}`);
    if (top.current && top.current.getBoundingClientRect().top < 0) top.current.scrollIntoView();
  };

  return (
    <div ref={top} className="scroll-mt-16 lg:scroll-mt-20">
      <div className="sticky top-[62px] z-10 -mx-4 bg-[#0D0D0D]/90 py-3 backdrop-blur-md sm:-mx-6 lg:top-[76px] lg:mx-0 lg:bg-transparent lg:backdrop-blur-none">
        <div
          role="group"
          aria-label="Show"
          className="flex gap-2 overflow-x-auto px-4 [scrollbar-width:none] sm:px-6 lg:px-0 [&::-webkit-scrollbar]:hidden"
        >
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              aria-pressed={tab === t.id}
              onClick={() => pick(t.id)}
              className={`shrink-0 rounded-full border px-4 py-2.5 text-sm font-semibold transition ${
                tab === t.id
                  ? "border-[#FF8B64] bg-[#FF8B64] text-[#0D0D0D]"
                  : "border-white/12 bg-[#1a1a1d] text-white/80 hover:border-white/30 hover:text-white"
              }`}
            >
              {t.tab}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-2 grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4 lg:gap-5">
        {PIECES.map((p, i) => (
          <PieceCard
            key={p.slug}
            piece={p}
            hidden={tab === "all" ? !showAll && i >= FIRST_SHOWN : p.collection !== tab}
          />
        ))}
      </div>

      {tab === "all" && !showAll && ALL_PIECES.length > FIRST_SHOWN && (
        <button
          type="button"
          onClick={() => setShowAll(true)}
          className="mx-auto mt-6 block rounded-2xl border border-white/15 bg-white/[0.05] px-8 py-3.5 text-sm font-semibold transition hover:bg-white/10 sm:text-base"
        >
          Show all {ALL_PIECES.length} pieces
        </button>
      )}
    </div>
  );
}
