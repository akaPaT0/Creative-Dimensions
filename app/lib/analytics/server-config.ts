/**
 * Analytics writes go to the shared production Supabase project, so they are
 * on only for the production deployment by default. CD_ANALYTICS=on enables
 * them elsewhere (a preview or local test), CD_ANALYTICS=off disables them.
 */
export function analyticsWritesEnabled() {
  const flag = process.env.CD_ANALYTICS?.trim().toLowerCase();
  if (flag === "off") return false;
  if (flag === "on") return true;
  return process.env.VERCEL_ENV === "production";
}

/** Vercel's visitor location headers (absent locally). */
export function geoFromHeaders(headers: Headers) {
  const country = headers.get("x-vercel-ip-country")?.trim().toUpperCase() ?? "";
  let city = headers.get("x-vercel-ip-city")?.trim() ?? "";
  try {
    city = decodeURIComponent(city);
  } catch {
    city = "";
  }
  return {
    country: /^[A-Z]{2}$/.test(country) ? country : null,
    city: city ? city.slice(0, 80) : null,
  };
}
