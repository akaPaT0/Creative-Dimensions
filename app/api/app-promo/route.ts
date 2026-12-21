import { NextResponse } from "next/server";
import { APP_PROMO } from "@/app/lib/app-promo";

// Tells the Android app (build 32+) whether the app-only discount is on, so it can
// show it in the cart before checkout. Built once at deploy time: no server time per
// request. The server still recalculates every order (app/api/orders/route.ts).
export const dynamic = "force-static";

export function GET() {
  return NextResponse.json({
    enabled: APP_PROMO.enabled,
    percent: APP_PROMO.percent,
    code: APP_PROMO.code,
    appliesTo: "items",
    stacksWithPromoCodes: false,
  });
}
