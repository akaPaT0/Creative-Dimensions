import type { MetadataRoute } from "next";
import { SITE_URL } from "@/app/lib/site";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        // SEO tool crawlers (Ahrefs, Semrush, Majestic, Moz): competitor research
        // tools, not customers. The owner asked to keep them out (Dec 2026).
        // Only these. Never add AI crawlers or assistants, search engines or
        // link previews here: most customers find the shop through AI. See AGENTS.md.
        userAgent: ["AhrefsBot", "AhrefsSiteAudit", "SemrushBot", "SiteAuditBot", "MJ12bot", "rogerbot", "dotbot"],
        disallow: ["/"],
      },
      {
        userAgent: "OAI-SearchBot",
        // Product photos are served from /api/img; crawlers must be able to fetch them.
        allow: ["/", "/api/img"],
        disallow: [
          "/admin",
          "/admin/*",
          "/api/*",
          "/user",
          "/user/*",
          "/checkout",
          "/orders",
          "/orders/*",
          "/invoice/*",
          "/sign-in",
          "/sign-in/*",
          "/sign-up",
          "/sign-up/*",
        ],
      },
      {
        userAgent: "*",
        // Product photos are served from /api/img; crawlers must be able to fetch them.
        allow: ["/", "/api/img"],
        disallow: [
          "/admin",
          "/admin/*",
          "/api/*",
          "/user",
          "/user/*",
          "/checkout",
          "/orders",
          "/orders/*",
          "/invoice/*",
          "/sign-in",
          "/sign-in/*",
          "/sign-up",
          "/sign-up/*",
        ],
      },
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
    host: SITE_URL,
  };
}
