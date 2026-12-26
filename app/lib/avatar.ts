/**
 * The photo to show for a signed-in user. A photo uploaded in the shop wins.
 * Supabase overwrites `avatar_url` with the Google photo at every Google
 * sign-in, so the shop keeps its own copy in `shop_avatar_url`.
 */
export function userAvatar(metadata: Record<string, unknown> | null | undefined): string {
  const text = (value: unknown) => (typeof value === "string" ? value.trim() : "");
  return text(metadata?.shop_avatar_url) || text(metadata?.avatar_url);
}
