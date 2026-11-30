import { NextResponse } from "next/server";
import { isShopAdmin, requireSupabaseUser } from "@/app/lib/supabase/auth-server";
import { supabaseAdmin } from "@/app/lib/supabase/admin";
import { PUBLIC_ASSET_BUCKET } from "@/app/lib/supabase/storage";
import { enforceRateLimits, getClientIp } from "@/app/lib/security/rate-limiter";
import { readBoundedBody } from "@/app/lib/security/request-body";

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

  const raw = await readBoundedBody(req, 1024);
  let confirm = "";
  try {
    confirm = raw ? String(JSON.parse(new TextDecoder().decode(raw))?.confirm ?? "") : "";
  } catch {
    // Treated as unconfirmed below.
  }
  if (confirm !== "DELETE") return reply({ error: "Confirm the deletion to continue." }, 400);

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

  const res = reply({ ok: true });
  res.cookies.set("cd_supabase_token", "", { path: "/", maxAge: 0 });
  return res;
}
