"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ImageOff, X } from "lucide-react";
import type { ReviewPhoto } from "@/app/lib/review-photos";

function PhotoImage({ src, label, enlarged = false }: { src: string; label: string; enlarged?: boolean }) {
  const [status, setStatus] = useState<"loading" | "loaded" | "failed">("loading");
  const syncStatus = useCallback((img: HTMLImageElement | null) => {
    if (img?.complete) setStatus(img.naturalWidth ? "loaded" : "failed");
  }, []);

  return (
    <div className={"relative grid place-items-center overflow-hidden bg-white/[0.06] "
      + (enlarged ? "h-full w-full rounded-xl" : "aspect-square w-full rounded-lg")}>
      {status === "loading" && (
        <span aria-hidden="true" className="absolute inset-0 bg-white/[0.08] motion-safe:animate-pulse" />
      )}
      {status === "failed" && (
        <span className="grid justify-items-center gap-1 px-1 text-center text-[11px] text-white/65">
          <ImageOff size={18} aria-hidden="true" /> Photo unavailable
        </span>
      )}
      {/* eslint-disable-next-line @next/next/no-img-element -- endpoint is already optimized and checks moderation on every load */}
      <img
        ref={syncStatus}
        src={src}
        alt={label}
        loading={enlarged ? "eager" : "lazy"}
        decoding="async"
        onLoad={() => setStatus("loaded")}
        onError={() => setStatus("failed")}
        className={"absolute inset-0 h-full w-full " + (enlarged ? "object-contain" : "object-cover")
          + (status === "loaded" ? "" : " invisible")}
      />
    </div>
  );
}

function PhotoDialog({ photo, label, onDismiss }: { photo: ReviewPhoto; label: string; onDismiss: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => { if (element?.open) element.close(); };
  }, []);

  function dismiss() {
    dialog.current?.close();
    onDismiss();
  }

  return (
    <dialog
      ref={dialog}
      aria-label={label}
      onCancel={(event) => { event.preventDefault(); dismiss(); }}
      onClick={(event) => { if (event.target === event.currentTarget) dismiss(); }}
      className="fixed inset-0 m-auto max-h-none max-w-none bg-transparent p-0 text-white backdrop:bg-black/85"
    >
      <div className="relative h-[min(78dvh,800px)] w-[min(92vw,1000px)]">
        <PhotoImage src={photo.fullUrl} label={label} enlarged />
        <button
          type="button"
          aria-label="Close photo"
          onClick={dismiss}
          className="absolute right-2 top-2 grid h-10 w-10 place-items-center rounded-full border border-white/20 bg-black/80 text-white outline-offset-2 focus-visible:outline-[#FF8B64]"
        >
          <X size={21} aria-hidden="true" />
        </button>
      </div>
    </dialog>
  );
}

export default function ReviewPhotoGallery({ photos, compact = false }: { photos: ReviewPhoto[]; compact?: boolean }) {
  const [selected, setSelected] = useState<number | null>(null);
  const opener = useRef<HTMLButtonElement>(null);
  if (!photos.length) return null;
  const opened = selected === null ? undefined : photos[selected];

  return (
    <div className={"flex gap-2 " + (compact ? "mt-2.5" : "mt-3")}>
      {photos.map((photo, index) => (
        <button
          key={photo.thumbnailUrl}
          type="button"
          aria-label={"Open review photo " + (index + 1)}
          className={"shrink-0 rounded-lg outline-offset-2 focus-visible:outline-2 focus-visible:outline-[#FF8B64] "
            + (compact ? "w-14" : "w-[min(28%,88px)]")}
          onClick={(event) => {
            opener.current = event.currentTarget;
            setSelected(index);
          }}
        >
          <PhotoImage src={photo.thumbnailUrl} label="" />
        </button>
      ))}
      {opened && (
        <PhotoDialog
          photo={opened}
          label={"Review photo " + ((selected ?? 0) + 1)}
          onDismiss={() => {
            setSelected(null);
            opener.current?.focus({ preventScroll: true });
          }}
        />
      )}
    </div>
  );
}
