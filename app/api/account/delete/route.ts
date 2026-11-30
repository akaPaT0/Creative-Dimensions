import { NextResponse } from "next/server";
import { isShopAdmin, requireSupabaseUser } from "@/app/lib/supabase/auth-server";
import { supabaseAdmin } from "@/app/lib/supabase/admin";
import { PUBLIC_ASSET_BUCKET } from "@/app/lib/supabase/storage";
import { enforceRateLimits, getClientIp } from "@/app/lib/security/rate-limiter";
import { readBoundedBody } from "@/app/lib/security/request-body";
import { telegramNotify } from "@/app/lib/telegram";
import { DELETION_DETAILS_MAX, deletionReasonLabel } from "@/app/lib/deletion-reasons";

const SUPPORT_EMAIL = "support@creativedimensionslb.com";
const noStore = { "Cache-Control": "no-store" };

function reply(body: Record<string, unknown>, status = 200) {
  return NextResponse.json(body, { status, headers: noStore });
}

// The login is shared with the owner's other apps. Self-service deletion only
// covers shop customers; anyone with data elsewhere is handled by support.
const OTHER_APP_DATA: ReadonlyArray<readonly [table: string, column: string]> = [
  ["cc_projects", "owner_id"],
  ["cc_assets", "owner_id"],
  ["mailboxes", "user_id"],
  ["companies", "created_by"],
  ["company_members", "user_id"],
];

async function usesOtherApps(userId: string) {
  for (const [table, column] of OTHER_APP_DATA) {
    const { count, error } = await supabaseAdmin
      .from(table)
      .select(column, { count: "exact", head: true })
      .eq(column, userId);
    if (error) throw error;
    if (count) return true;
  }
  return false;
}

export async function POST(req: Request) {
  const auth = await requireSupabaseUser(req);
  if ("response" in auth) return auth.response;

  const limited = await enforceRateLimits(
    ["account-delete-user", auth.userId, 5, 3600],
    ["account-delete-ip", getClientIp(req.headers), 20, 3600],
  );
  if (limited) return limited;

  const raw = await readBoundedBody(req, 4096);
  let body: Record<string, unknown> = {};
  try {
    const parsed = raw ? JSON.parse(new TextDecoder().decode(raw)) : null;
    if (parsed && typeof parsed === "object") body = parsed;
  } catch {
    // Treated as unconfirmed below.
  }
  if (body.confirm !== "DELETE") return reply({ error: "Confirm the deletion to continue." }, 400);
  const reasonId = typeof body.reason === "string" ? body.reason : "";
  const reason = reasonId ? deletionReasonLabel(reasonId) : "";
  if (reasonId && !reason) return reply({ error: "Choose one of the listed reasons." }, 400);
  const details = typeof body.details === "string"
    // Plain text only: drop control characters and keep it short.
    ? body.details.replace(/[\u0000-\u0008\u000B-\u001F\u007F]/g, "").trim().slice(0, DELETION_DETAILS_MAX)
    : "";

  if (isShopAdmin(auth.user)) {
    return reply({ error: "The shop owner account can't be deleted here." }, 403);
  }

  try {
    if (await usesOtherApps(auth.userId)) {
      return reply({
        error: `This login is also used by another Creative Dimensions service. Email ${SUPPORT_EMAIL} and we'll delete it for you.`,
        support: SUPPORT_EMAIL,
      }, 409);
    }

    // Best effort: a missing avatar is fine.
    await supabaseAdmin.storage.from(PUBLIC_ASSET_BUCKET).remove([`avatars/${auth.userId}/current.webp`]);

    // Profile, addresses, likes and wishlist cascade; orders are kept unlinked.
    const { error } = await supabaseAdmin.auth.admin.deleteUser(auth.userId);
    if (error) throw error;
  } catch (error) {
    console.error("Account deletion failed:", error);
    return reply({ error: `Something went wrong. Please try again or email ${SUPPORT_EMAIL}.` }, 500);
  }

  // Anonymous feedback for the owner. The account is gone, so no name or email is included.
  if (reason || details) {
    const source = body.source === "android" ? "Android app" : "Website";
    const message = ["A customer deleted their account", `Reason: ${reason || "Not given"}`,
      details ? `Comment: ${details}` : "", `From: ${source}`].filter(Boolean).join("\n");
    await telegramNotify(message).catch((error) => console.error("Deletion feedback not sent:", error));
  }

  const res = reply({ ok: true });
  res.cookies.set("cd_supabase_token", "", { path: "/", maxAge: 0 });
  return res;
}
