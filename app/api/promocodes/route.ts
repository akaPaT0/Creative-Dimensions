import { NextResponse } from "next/server";
import { findPromo } from "@/app/lib/supabase/promo-store";
import { normalizePromoCode } from "@/app/lib/promocodes";
import { enforceRateLimits, getClientIp } from "@/app/lib/security/rate-limiter";

// Looks up ONE code the customer typed. The full list of codes is never sent to
// the browser, so private codes can't be read by visiting this address.
export async function GET(req: Request) {
  try {
    const code = normalizePromoCode(new URL(req.url).searchParams.get("code"));
    if (!code || code.length > 64) return NextResponse.json({ promos: [] });

    const ip = getClientIp(req.headers);
    const limit = await enforceRateLimits(["promo:short", ip, 12, 60], ["promo:long", ip, 60, 3600]);
    if (limit) return limit;

    const match = await findPromo(code);
    if (!match?.active) return NextResponse.json({ promos: [] });

    return NextResponse.json({
      promos: [
        {
          code: match.code,
          label: match.label,
          description: match.description,
          type: match.type,
          value: match.value,
          minSubtotal: match.minSubtotal,
          maxDiscount: match.maxDiscount,
        },
      ],
    });
  } catch (error) {
    console.error("Public promo code request failed:", error);
    return NextResponse.json({ error: "Promo codes are temporarily unavailable. Please try again." }, { status: 503 });
  }
}
