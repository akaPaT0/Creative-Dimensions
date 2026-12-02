import { parseDevice, parseDeviceMutation } from "@/app/lib/notify/contract";
import { notificationBody, notificationError, notificationUnavailable } from "@/app/lib/notify/http";
import { enforceRateLimits, getClientIp } from "@/app/lib/security/rate-limiter";
import { supabaseAdmin } from "@/app/lib/supabase/admin";
import { getCookieToken, requireSupabaseUser } from "@/app/lib/supabase/auth-server";

export const runtime = "nodejs";

async function changeDevice(req: Request, method: "POST" | "PATCH" | "DELETE") {
  try {
    const bearer = req.headers.get("authorization");
    const origin = req.headers.get("origin");
    if (!bearer && ((origin && origin !== new URL(req.url).origin)
      || req.headers.get("sec-fetch-site") === "cross-site")) {
      return notificationError(403, "Forbidden");
    }

    const ip = getClientIp(req.headers);
    const quota = await enforceRateLimits(["notify-devices", ip, 60, 60], ["notify-devices-daily", ip, 500, 86400]);
    if (quota) return quota;
    const body = await notificationBody(req);
    const signedIn = Boolean(bearer || await getCookieToken());
    const auth = signedIn ? await requireSupabaseUser(req) : null;
    if (auth && "response" in auth) return auth.response;

    // Possession of the opaque token identifies a device. A signed-out POST
    // explicitly detaches it so Android and web can reuse a guest subscription.
    if (method === "POST") {
      const device = parseDevice(body);
      if (!device) return notificationError(400, "Invalid device registration.");
      const { error } = await supabaseAdmin.rpc("cd_notify_register_device", {
        p_user: auth?.userId ?? null,
        p_platform: device.platform,
        p_token: device.token,
        p_keys: device.keys,
        p_promos: device.promos,
        p_app_version: device.app_version,
      });
      if (error) throw error;
    } else {
      const device = parseDeviceMutation(body, method === "PATCH");
      if (!device) return notificationError(400, "Invalid device request.");
      const table = supabaseAdmin.from("cd_push_devices");
      const query = method === "DELETE" ? table.delete() : table.update({ promos: device.promos });
      const { error } = await query.eq("token", device.token);
      if (error) throw error;
    }
    return new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return notificationUnavailable("device", error);
  }
}

export const POST = (req: Request) => changeDevice(req, "POST");
export const PATCH = (req: Request) => changeDevice(req, "PATCH");
export const DELETE = (req: Request) => changeDevice(req, "DELETE");
