export const GOOGLE_CALLBACK_PATH = "/auth/callback";

const siteOrigin = "https://www.creativedimensionslb.com";

export function googleReturnPath(value: string | null): string {
  if (!value?.startsWith("/") || value.startsWith("//")) return "/";

  try {
    const decoded = decodeURIComponent(value.split(/[?#]/, 1)[0]);
    if (decoded.startsWith("//") || /[\\\u0000-\u0020\u007f]/.test(decoded)) return "/";

    const url = new URL(value, siteOrigin);
    if (url.origin !== siteOrigin || url.pathname.startsWith("//")) return "/";

    const path = decodeURIComponent(url.pathname);
    if (path.startsWith("//") || /^\/(?:auth|api)(?:\/|$)/i.test(path)) return "/";
    if (/^\/sign-(?:in|up)(?:\/|$)/i.test(path)) return "/user";
    return url.pathname + url.search;
  } catch {
    return "/";
  }
}
