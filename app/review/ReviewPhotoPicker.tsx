"use client";

import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { ImagePlus, X } from "lucide-react";
import { REVIEW_PHOTOS, REVIEW_PHOTO_FORMAT_ERROR, reviewPhotoFormat } from "@/app/lib/review-photos";

async function compress(file: File): Promise<File> {
  if (file.size > REVIEW_PHOTOS.sourceBytes) throw new Error("Choose a photo under 20 MB.");
  if (!reviewPhotoFormat(new Uint8Array(await file.slice(0, 12).arrayBuffer()))) {
    throw new Error(REVIEW_PHOTO_FORMAT_ERROR);
  }

  let image: ImageBitmap | HTMLImageElement;
  let release: () => void;
  try {
    const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
    image = bitmap;
    release = () => bitmap.close();
  } catch {
    // Older mobile browsers can decode through an image element instead.
    const url = URL.createObjectURL(file);
    const element = new Image();
    element.src = url;
    try {
      await element.decode();
    } catch {
      URL.revokeObjectURL(url);
      throw new Error("This photo could not be read. Try exporting a new JPEG copy.");
    }
    image = element;
    release = () => URL.revokeObjectURL(url);
  }

  const canvas = document.createElement("canvas");
  try {
    const context = canvas.getContext("2d", { alpha: false });
    if (!context) throw new Error("This browser could not prepare the photo.");
    const ratio = Math.min(1, REVIEW_PHOTOS.fullEdge / Math.max(image.width, image.height));
    canvas.width = Math.max(1, Math.round(image.width * ratio));
    canvas.height = Math.max(1, Math.round(image.height * ratio));
    for (const quality of [0.86, 0.72]) {
      context.fillStyle = "#ffffff";
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
      if (blob?.size && blob.size <= REVIEW_PHOTOS.uploadBytes) {
        return new File([blob], "review-photo.jpg", { type: "image/jpeg" });
      }
    }
    throw new Error("This photo is too large after compression. Try a smaller copy.");
  } finally {
    release();
    canvas.width = canvas.height = 0;
  }
}

function Preview({ file }: { file: File }) {
  const image = useRef<HTMLImageElement>(null);
  useEffect(() => {
    const element = image.current;
    if (!element) return;
    const url = URL.createObjectURL(file);
    element.src = url;
    return () => URL.revokeObjectURL(url);
  }, [file]);

  // eslint-disable-next-line @next/next/no-img-element -- local preview from a short-lived blob
  return <img ref={image} alt="" className="h-full w-full object-cover" />;
}

export type SelectedReviewPhoto = { id: number; file: File };

export default function ReviewPhotoPicker({
  photos,
  onChange,
  preparing,
  onPreparing,
  disabled,
}: {
  photos: SelectedReviewPhoto[];
  onChange: (photos: SelectedReviewPhoto[]) => void;
  preparing: boolean;
  onPreparing: (preparing: boolean) => void;
  disabled: boolean;
}) {
  const [error, setError] = useState("");
  const nextId = useRef(0);
  const input = useRef<HTMLInputElement>(null);

  async function select(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.currentTarget.files ?? []);
    event.currentTarget.value = "";
    if (!files.length) return;
    if (files.length + photos.length > REVIEW_PHOTOS.count) {
      setError("Choose up to three photos in total.");
      return;
    }

    onPreparing(true);
    setError("");
    const added: SelectedReviewPhoto[] = [];
    const errors = new Set<string>();
    try {
      for (const file of files) {
        try {
          added.push({ id: nextId.current++, file: await compress(file) });
        } catch (err) {
          errors.add(err instanceof Error ? err.message : "This photo could not be added.");
        }
      }
      onChange([...photos, ...added]);
      setError([...errors].join(" "));
    } finally {
      onPreparing(false);
    }
  }

  return (
    <fieldset className="space-y-2.5" disabled={disabled || preparing}>
      <legend className="text-xs font-semibold uppercase tracking-[0.08em] text-white/50">
        Product photos <span className="normal-case tracking-normal text-white/40">(optional)</span>
      </legend>
      <p id="review-photo-help" className="text-xs text-white/55">
        Up to 3 JPEG, PNG or WebP photos, 20 MB each. Photos are compressed before sending.
      </p>
      {photos.length > 0 && (
        <ul className="flex flex-wrap gap-2">
          {photos.map(({ id, file }, index) => (
            <li key={id} className="relative h-20 w-20 overflow-hidden rounded-xl border border-white/10 bg-white/5">
              <Preview file={file} />
              <button
                type="button"
                aria-label={"Remove photo " + (index + 1)}
                className="absolute right-0 top-0 grid h-8 w-8 place-items-center rounded-bl-lg bg-black/80 text-white focus-visible:outline-2 focus-visible:outline-[#FF8B64]"
                onClick={() => { onChange(photos.filter((photo) => photo.id !== id)); setError(""); }}
              >
                <X size={16} aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <input
        ref={input}
        type="file"
        multiple
        hidden
        accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
        aria-label="Choose product photos"
        onChange={select}
      />
      {photos.length < REVIEW_PHOTOS.count && (
        <button
          type="button"
          onClick={() => input.current?.click()}
          aria-describedby="review-photo-help"
          className="inline-flex items-center gap-2 rounded-xl border border-white/15 px-3.5 py-2 text-sm font-semibold text-white/85 hover:bg-white/5 focus-visible:outline-2 focus-visible:outline-[#FF8B64] disabled:opacity-50"
        >
          <ImagePlus size={17} aria-hidden="true" />
          {preparing ? "Preparing photos…" : "Add photos"}
        </button>
      )}
      {error && <p role="alert" className="text-xs text-red-200">{error}</p>}
    </fieldset>
  );
}
