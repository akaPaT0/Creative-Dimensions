import { after, NextResponse } from "next/server";
import { broadcast, prepareBroadcast, prepareTest } from "@/app/lib/notify";
import { adminOrderNotice } from "@/app/lib/notify/admin-orders";
import { parseAnnouncement, type Announcement } from "@/app/lib/notify/contract";
import { notificationBody, notificationError, notificationUnavailable } from "@/app/lib/notify/http";
import { enforceRateLimits } from "@/app/lib/security/rate-limiter";
import { supabaseAdmin } from "@/app/lib/supabase/admin";
import { requireSupabaseAdmin } from "@/app/lib/supabase/auth-server";

export const runtime = "nodejs";
export const maxDuration = 300;

const defaultTest: Announcement = {
  kind: "promo",
  title: "Creative Dimensions test notification",
  body: "Your device is set up to receive Creative Dimensions notifications.",
  url: "/shop",
  image_url: null,
  audience: { platform: "all", liked_product_id: null },
};

function json(value: object) {
  return NextResponse.json(value, { headers: { "Cache-Control": "private, no-store" } });
}

async function test(userId: string, notice: Announcement) {
  const quota = await enforceRateLimits(["notify-admin-test", userId, 10, 60]);
  if (quota) return quota;
  const job = await prepareTest(userId, notice);
  after(async () => {
    try {
      await job.send();
    } catch {
      console.error("Notification test failed");
    }
  });
  return json({ id: job.id, device_count: job.device_count });
}

export async function GET(req: Request) {
  try {
    const auth = await requireSupabaseAdmin(req);
    if ("response" in auth) return auth.response;
    if (new URL(req.url).searchParams.get("test") === "1") {
      if (!req.headers.get("authorization")?.startsWith("Bearer ")) {
        return notificationError(403, "Forbidden");
      }
      return await test(auth.userId, defaultTest);
    }
    const { data, error } = await supabaseAdmin.from("cd_notify_broadcasts")
      .select("*").order("created_at", { ascending: false }).limit(100);
    if (error) throw error;
    return json({ history: data });
  } catch (error) {
    return notificationUnavailable("admin history or test", error);
  }
}

export async function POST(req: Request) {
  try {
    const auth = await requireSupabaseAdmin(req);
    if ("response" in auth) return auth.response;
    const testMode = new URL(req.url).searchParams.get("test");
    if (testMode === "admin-order") {
      const quota = await enforceRateLimits(["notify-admin-test", auth.userId, 10, 60]);
      if (quota) return quota;
      if (!process.env.FIREBASE_SERVICE_ACCOUNT) {
        return notificationError(503, "Android push isn’t configured on this deployment.");
      }
      const job = await prepareTest(auth.userId, adminOrderNotice(), "android");
      const counts = await job.send();
      return json({ device_count: job.device_count, ...counts });
    }
    if (testMode !== null && testMode !== "1") return notificationError(400, "Invalid test mode.");
    const notice = parseAnnouncement(await notificationBody(req));
    if (!notice) return notificationError(400, "Invalid notification title, message, link, image or audience.");
    if (testMode === "1") return await test(auth.userId, notice);

    const quota = await enforceRateLimits(["notify-admin-send", auth.userId, 5, 60]);
    if (quota) return quota;
    if (notice.audience.liked_product_id) {
      const { data, error } = await supabaseAdmin.from("products").select("SKU")
        .eq("SKU", notice.audience.liked_product_id).limit(1);
      if (error) throw error;
      if (!data.length) return notificationError(400, "The selected product no longer exists.");
    }
    const job = await prepareBroadcast(auth.userId, notice);
    after(() => broadcast(job));
    return json({ id: job.id, device_count: job.device_count });
  } catch (error) {
    return notificationUnavailable("admin send", error);
  }
}
