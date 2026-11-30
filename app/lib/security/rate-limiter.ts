import { createHmac } from "node:crypto";
import { isIP } from "node:net";
import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/app/lib/supabase/admin";

type Rule = readonly [scope: string, subject: string, limit: number, seconds: number];

export function getClientIp(headers: Headers) {
  if (process.env.VERCEL !== "1") return "127.0.0.1";
  const ip = headers.get("x-vercel-forwarded-for")?.trim() ?? "";
  if (isIP(ip) === 6) {
    return new URL(`http://[${ip}]`).hostname.slice(1, -1);
  }
  return isIP(ip) === 4 ? ip : "unknown";
}

export async function enforceRateLimits(...rules: Rule[]) {
  const secret = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!secret) return NextResponse.json({ error: "Temporarily unavailable." }, { status: 503 });
  for (const [scope, identifier, limit, seconds] of rules) {
    const subject = createHmac("sha256", secret).update(JSON.stringify(["cd-rate-limit", scope, identifier])).digest("hex");
    try {
      const consume = async (): Promise<number | null> => {
        try {
          const { data, error } = await supabaseAdmin.rpc("cd_consume_rate_limit", {
            p_scope: scope, p_subject: subject, p_limit: limit, p_seconds: seconds,
          }).abortSignal(AbortSignal.timeout(4000));
          return !error && typeof data === "number" ? data : null;
        } catch {
          return null;
        }
      };
      let data = await consume();
      if (data === null) {
        // One retry: a single dropped connection shouldn't refuse the request.
        await new Promise((resolve) => setTimeout(resolve, 300));
        data = await consume();
      }
      if (data === null) throw new Error("Rate limit unavailable");
      if (data > 0) {
        return NextResponse.json(
          { error: "Too many requests. Please wait and try again." },
          { status: 429, headers: { "Retry-After": String(data), "Cache-Control": "no-store" } }
        );
      }
    } catch {
      console.error("Creative Dimensions rate limit unavailable", scope);
      return NextResponse.json({ error: "Temporarily unavailable." }, { status: 503 });
    }
  }
  return null;
}
