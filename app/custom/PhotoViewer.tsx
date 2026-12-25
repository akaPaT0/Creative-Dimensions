"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { OrderButtons, VIEW_PHOTO_EVENT } from "./OrderActions";
import Photo from "./Photo";
import { ALL_PIECES, photoAlt, type Piece } from "./pieces";

/** Full-screen photo with both ways to order. Opened by a card in PieceBrowser. */
export default function PhotoViewer() {
  const ref = useRef<HTMLDialogElement>(null);
  const touchX = useRef<number | null>(null);
  const [shot, setShot] = useState<{ piece: Piece; n: number } | null>(null);

  useEffect(() => {
    const open = (e: Event) => {
      const { slug, n } = (e as CustomEvent<{ slug: string; n: number }>).detail;
      const piece = ALL_PIECES.find((p) => p.slug === slug);
      if (!piece) return;
      setShot({ piece, n });
      if (!ref.current?.open) ref.current?.showModal();
      document.documentElement.style.overflow = "hidden";
    };
    window.addEventListener(VIEW_PHOTO_EVENT, open);
    return () => {
      window.removeEventListener(VIEW_PHOTO_EVENT, open);
      document.documentElement.style.overflow = "";
    };
  }, []);

  const close = () => ref.current?.close();
  const step = (by: number) => setShot((s) => s && { ...s, n: ((s.n - 1 + by + s.piece.photos) % s.piece.photos) + 1 });
  const arrow =
    "absolute top-1/2 -translate-y-1/2 rounded-full bg-black/45 p-3 text-white backdrop-blur transition hover:bg-black/70";

  return (
    <dialog
      ref={ref}
      aria-label="Photo"
      onClose={() => {
        setShot(null);
        document.documentElement.style.overflow = "";
      }}
      onKeyDown={(e) => {
        if (e.key === "ArrowLeft") step(-1);
        if (e.key === "ArrowRight") step(1);
      }}
      onClick={(e) => e.target === e.currentTarget && close()}
      className="m-0 h-dvh max-h-none w-screen max-w-none bg-[#0D0D0D] text-white backdrop:bg-transparent"
    >
      {shot && (
        <div className="mx-auto flex h-full max-w-3xl flex-col px-4 pb-5 pt-3">
          <div className="flex items-center justify-between pb-3">
            <p className="text-sm tabular-nums text-white/60">
              {shot.piece.photos > 1 ? `View ${shot.n} of ${shot.piece.photos}` : ""}
            </p>
            <button type="button" aria-label="Close photo" onClick={close} className="rounded-full p-2.5 hover:bg-white/10">
              <X size={22} aria-hidden="true" />
            </button>
          </div>
          <div
            className="relative min-h-0 flex-1"
            onTouchStart={(e) => {
              touchX.current = e.touches.length === 1 ? e.touches[0].clientX : null;
            }}
            onTouchEnd={(e) => {
              if (touchX.current === null) return;
              const dx = e.changedTouches[0].clientX - touchX.current;
              touchX.current = null;
              if (Math.abs(dx) > 45) step(dx > 0 ? -1 : 1);
            }}
          >
            <Photo
              key={`${shot.piece.slug}-${shot.n}`}
              slug={shot.piece.slug}
              n={shot.n}
              alt={photoAlt(shot.piece, shot.n)}
              sizes="(max-width: 768px) 100vw, 800px"
              className="h-full w-full object-contain"
            />
            {shot.piece.photos > 1 && (
              <>
                <button type="button" aria-label="Previous photo" onClick={() => step(-1)} className={`${arrow} left-1`}>
                  <ChevronLeft size={22} aria-hidden="true" />
                </button>
                <button type="button" aria-label="Next photo" onClick={() => step(1)} className={`${arrow} right-1`}>
                  <ChevronRight size={22} aria-hidden="true" />
                </button>
              </>
            )}
          </div>
          <div className="flex flex-col gap-3 pt-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-lg font-bold">{shot.piece.title}</p>
              <p className="mt-0.5 text-sm text-white/60">{shot.piece.text}</p>
            </div>
            <OrderButtons piece={shot.piece} onOrder={close} className="shrink-0" />
          </div>
        </div>
      )}
    </dialog>
  );
}
