import { analyticsRoute, countBy, fetchAll, T, type SessionRow } from "@/app/lib/analytics/admin-query";
import { supabaseAdmin } from "@/app/lib/supabase/admin";

// Filter choices (sources, devices, countries) seen in the range, most common first.
export async function GET(req: Request) {
  return analyticsRoute(req, async (p) => {
    const { rows } = await fetchAll<Pick<SessionRow, "source" | "device" | "country" | "platform">>(
      () =>
        supabaseAdmin
          .from(T.sessions)
          .select("source, device, country, platform")
          .gte("started_at", p.from)
          .lt("started_at", p.to)
          .order("started_at", { ascending: false }),
      5000
    );
    const list = (key: keyof (typeof rows)[number]) =>
      [...countBy(rows, (r) => r[key]).entries()].sort((a, b) => b[1] - a[1]).map(([value]) => value);
    return { sources: list("source"), devices: list("device"), countries: list("country"), platforms: list("platform") };
  });
}
