import { NextResponse, type NextFetchEvent, type NextRequest } from "next/server";
import { classifyBot } from "@/app/lib/analytics/bots";
import { analyticsWritesEnabled, geoFromHeaders } from "@/app/lib/analytics/server-config";

/**
 * Logs page requests from known bots (AI crawlers, link previews, search
 * engines...). People are counted by the browser tracker instead. The insert
 * runs after the response is sent, so pages are never slowed, and a failure
 * is ignored.
 */
export function proxy(request: NextRequest, event: NextFetchEvent) {
  const userAgent = request.headers.get("user-agent");
  const bot = classifyBot(userAgent);
  if (!bot || !analyticsWritesEnabled()) return NextResponse.next();

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return NextResponse.next();

  const { country } = geoFromHeaders(request.headers);
  const row = {
    bot_name: bot.name,
    bot_kind: bot.kind,
    operator: bot.operator,
    path: request.nextUrl.pathname.slice(0, 300),
    query: request.nextUrl.search.slice(1, 301) || null,
    user_agent: userAgent?.slice(0, 400) || null,
    country,
    referer: request.headers.get("referer")?.slice(0, 300) || null,
  };

  event.waitUntil(
    fetch(`${url}/rest/v1/cd_analytics_bot_hits`, {
      method: "POST",
      headers: {
        apikey: key,
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
        Prefer: "return=minimal",
      },
      body: JSON.stringify(row),
      signal: AbortSignal.timeout(4000),
    }).then(
      () => undefined,
      () => undefined
    )
  );
  return NextResponse.next();
}

export const config = {
  // Pages, robots.txt and sitemaps only: no Next.js assets, API routes, catalog
  // photos, models or other files, and no in-app prefetches.
  matcher: [
    {
      source:
        "/((?!_next/|api/|catalog-variants/|products/|models/|music/|favicon\\.ico|icon\\.png|.*\\.(?:png|jpe?g|webp|gif|svg|ico|avif|css|js|map|woff2?|ttf|otf|glb|gltf|stl|3mf|obj|mp3|mp4|webm|vcf|pdf|json|webmanifest|html)$).*)",
      missing: [
        { type: "header", key: "next-router-prefetch" },
        { type: "header", key: "purpose", value: "prefetch" },
      ],
    },
  ],
};
