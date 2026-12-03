import "server-only";
import { isShopAdmin } from "@/app/lib/supabase/auth-server";
import { supabaseAdmin } from "@/app/lib/supabase/admin";
import { notifyUser } from "./index";
import { UUID, type Notice } from "./contract";

export function adminOrderNotice(orderId?: string): Notice {
  return {
    kind: "order",
    title: orderId ? "New shop order" : "Test: new shop order",
    body: orderId
      ? "A new order is ready to review in Admin."
      : "Your Android order alerts are working. This was not a real order.",
    url: "/admin?tab=orders",
    image_url: null,
    ...(orderId ? { data: { order_id: orderId } } : {}),
  };
}

export async function notifyShopAdminOfOrder(orderId: string) {
  // Match the admin page’s pinned and confirmed shop owner, never the buyer’s
  // identity or role claims. Fail closed on previews without that pin as well.
  const adminId = process.env.CD_ADMIN_USER_ID?.trim();
  if (!adminId || !UUID.test(adminId)) return;
  const { data, error } = await supabaseAdmin.auth.admin.getUserById(adminId);
  if (error) throw error;
  if (data.user?.id !== adminId || !isShopAdmin(data.user)) return;
  await notifyUser(adminId, adminOrderNotice(orderId), "android");
}
