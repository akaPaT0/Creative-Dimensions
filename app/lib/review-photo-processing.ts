import sharp from "sharp";
import { reviewPhotoFormat, REVIEW_PHOTOS, REVIEW_PHOTO_FORMAT_ERROR } from "./review-photos";

export class InvalidReviewPhoto extends Error {}

export async function prepareReviewPhoto(file: File) {
  if (!file.size || file.size > REVIEW_PHOTOS.uploadBytes) {
    throw new InvalidReviewPhoto("That photo is too large to upload. Try a smaller copy.");
  }

  const input = Buffer.from(await file.arrayBuffer());
  const format = reviewPhotoFormat(input);
  if (!format) throw new InvalidReviewPhoto(REVIEW_PHOTO_FORMAT_ERROR);

  try {
    const source = sharp(input, {
      failOn: "warning",
      limitInputPixels: REVIEW_PHOTOS.inputPixels,
    });
    const meta = await source.metadata();
    if (meta.format !== format || !meta.width || !meta.height || (meta.pages ?? 1) !== 1) {
      throw new InvalidReviewPhoto("Choose a still JPEG, PNG or WebP photo.");
    }

    // Orient once, decode only one source at a time, and drop EXIF, GPS and other metadata.
    const full = await source.autoOrient()
      .resize({ width: REVIEW_PHOTOS.fullEdge, height: REVIEW_PHOTOS.fullEdge, fit: "inside", withoutEnlargement: true })
      .webp({ quality: 80, effort: 3 }).toBuffer();
    const thumb = await sharp(full)
      .resize({ width: REVIEW_PHOTOS.thumbEdge, height: REVIEW_PHOTOS.thumbEdge, fit: "inside", withoutEnlargement: true })
      .webp({ quality: 76, effort: 3 }).toBuffer();
    return { full, thumb };
  } catch (error) {
    if (error instanceof InvalidReviewPhoto) throw error;
    throw new InvalidReviewPhoto("This photo could not be read. Try a smaller JPEG, PNG or WebP copy.");
  }
}
