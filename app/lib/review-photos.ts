export const REVIEW_PHOTOS = {
  count: 3,
  sourceBytes: 20_000_000,
  uploadBytes: 1_300_000,
  multipartBytes: 4_100_000,
  inputPixels: 24_000_000,
  fullEdge: 1600,
  thumbEdge: 480,
};

export const REVIEW_PHOTO_FORMAT_ERROR = "Choose a JPEG, PNG or WebP photo. For HEIC, export a JPEG first.";

export type ReviewPhoto = {
  thumbnailUrl: string;
  fullUrl: string;
};

export type ReviewPhotoSize = "thumb" | "full";

export function reviewPhotoFormat(bytes: Uint8Array) {
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "jpeg";
  if ([137, 80, 78, 71, 13, 10, 26, 10].every((byte, index) => bytes[index] === byte)) return "png";
  if ([82, 73, 70, 70].every((byte, index) => bytes[index] === byte)
    && [87, 69, 66, 80].every((byte, index) => bytes[index + 8] === byte)) return "webp";
  return null;
}

export function reviewPhotoLinks(id: string, count = 0, admin = false): ReviewPhoto[] {
  const prefix = admin ? "/api/admin/reviews/photos/" : "/api/reviews/photos/";
  return Array.from({ length: Math.min(count, REVIEW_PHOTOS.count) }, (_, slot) => {
    const path = prefix + id + "/" + slot;
    return { thumbnailUrl: path + "/thumb", fullUrl: path + "/full" };
  });
}
