import "server-only";
import { supabaseAdmin } from "@/app/lib/supabase/admin";
import { getStorageObjectFromPublicUrl, PUBLIC_ASSET_BUCKET } from "@/app/lib/supabase/storage";

export const CUSTOMER_FILES_BUCKET = "cd-customer-files";
export const ATTACHMENT_LIFETIME_SECONDS = 7 * 86400;

export async function storeCustomerFile(path: string, bytes: Uint8Array, contentType: string) {
  const { error } = await supabaseAdmin.storage.from(CUSTOMER_FILES_BUCKET)
    .upload(path, bytes, { contentType, upsert: false, cacheControl: "0" });
  if (error) throw new Error("Customer file could not be stored");
}

export async function signCustomerFile(path: string, seconds: number, download = false) {
  const { data, error } = await supabaseAdmin.storage.from(CUSTOMER_FILES_BUCKET)
    .createSignedUrl(path, seconds, { download });
  if (error || !data?.signedUrl) return null;
  return data.signedUrl;
}

export function legacyOrderPreviewPath(url: string) {
  if (!url.startsWith("https://") && !url.startsWith("http://")) return null;
  try {
    if (new URL(url).origin !== new URL(process.env.NEXT_PUBLIC_SUPABASE_URL!).origin) return null;
  } catch {
    return null;
  }
  const object = getStorageObjectFromPublicUrl(url);
  return object?.bucket === PUBLIC_ASSET_BUCKET && /^order-previews\/[\w.-]+$/.test(object.path)
    ? object.path : null;
}
