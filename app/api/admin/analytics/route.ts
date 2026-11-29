import { NextResponse } from "next/server";
import { requireSupabaseAdmin } from "@/app/lib/supabase/auth-server";
import { supabaseAdmin } from "@/app/lib/supabase/admin";

export async function GET(req: Request) {
  const admin = await requireSupabaseAdmin(req);
  if ("response" in admin) return admin.response;

  const { data: stats, error } = await supabaseAdmin.rpc("cd_shop_customers");
  if (error || !stats) return NextResponse.json({ error: "Could not load shop analytics." }, { status: 503 });
  const { data: directory, error: directoryError } = await supabaseAdmin.rpc("cd_shop_customer_directory", { p_ids: stats.recent });
  if (directoryError) return NextResponse.json({ error: "Could not load shop customers." }, { status: 503 });

  type Customer = { id: string; full_name: string; username: string; email: string; created_at: string; last_sign_in_at: string | null };
  const byId = new Map((directory as Customer[]).map((user) => [user.id, user]));
  const users = (stats.recent as string[]).flatMap((id) => {
    const user = byId.get(id);
    return user ? [{
      id, fullName: user.full_name, username: user.username, email: user.email,
      createdAt: user.created_at, lastSignInAt: user.last_sign_in_at,
    }] : [];
  });
  return NextResponse.json({
    ok: true,
    metrics: { totalUsers: stats.total, activeLast7d: stats.last_week },
    users,
  }, { headers: { "Cache-Control": "private, no-store" } });
}
