import { after, NextResponse } from "next/server";
import { notifyUser } from "@/app/lib/notify";
import { shortenNotificationText } from "@/app/lib/notify/contract";
import { requireSupabaseAdmin } from "@/app/lib/supabase/auth-server";
import { supabaseAdmin } from "@/app/lib/supabase/admin";

type AdminOrderRow = {
  id: string;
  orderNumber: string;
  status: string;
  createdAt: string;
  subtotalUSD: number;
  shippingUSD: number;
  discountUSD: number;
  totalUSD: number;
  promoCode: string;
  itemsCount: number;
  items: Array<{
    productId: string;
    name: string;
    quantity: number;
    unitPriceUSD: number;
    lineTotalUSD: number;
  }>;
  invoice: {
    invoiceNumber: string;
    issuedAt: string;
    paymentStatus: string;
  };
  user: {
    id: string;
    fullName: string;
    email: string;
  };
  address: {
    fullName: string;
    phone: string;
    line1: string;
    city: string;
    state: string;
    postalCode: string;
    country: string;
  };
};

function json(res: unknown, status = 200) {
  return NextResponse.json(res, { status });
}

function asText(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

function asNumber(value: unknown) {
  if (typeof value !== "number" || !Number.isFinite(value)) return 0;
  return value;
}

async function requireAdmin(req: Request) {
  const admin = await requireSupabaseAdmin(req);
  if ("response" in admin) return { ok: false as const, res: admin.response };
  return { ok: true as const };
}

const ORDER_STATUSES = [
  "pending",
  "confirmed",
  "processing",
  "shipped",
  "delivered",
  "cancelled",
  "refunded",
] as const;

function normalizeStatus(value: unknown) {
  const status = asText(value).toLowerCase();
  return ORDER_STATUSES.includes(status as (typeof ORDER_STATUSES)[number]) ? status : "";
}

export async function GET(req: Request) {
  try {
    const admin = await requireAdmin(req);
    if (!admin.ok) return admin.res;

    // Fetch all orders from Supabase
    const { data: ordersData, error: ordersError } = await supabaseAdmin
      .from("orders")
      .select("*")
      .order("created_at", { ascending: false });

    if (ordersError) throw ordersError;
    const allOrders = ordersData ?? [];

    // Get unique user IDs from the orders
    // Orders of deleted accounts are kept with no user.
    const userIds = [...new Set(allOrders.map((o) => (o.user_id ? String(o.user_id) : "")))].filter(Boolean);

    const userMap = new Map<string, { fullName: string; email: string }>();
    if (userIds.length) {
      const { data: customers, error } = await supabaseAdmin.rpc("cd_shop_customer_directory", { p_ids: userIds });
      if (error) throw error;
      for (const user of customers ?? []) userMap.set(user.id, { fullName: user.full_name, email: user.email });
    }

    const rows: AdminOrderRow[] = allOrders.map((o) => {
      const userId = String(o.user_id ?? "");
      const userInfo = userMap.get(userId) ?? { fullName: userId ? "Unknown" : "Deleted account", email: "" };
      const items = Array.isArray(o.items) ? o.items : [];
      const itemsCount = items.reduce((sum: number, item: Record<string, unknown>) => sum + asNumber(item.quantity), 0);
      const invoice = (o.invoice ?? {}) as Record<string, unknown>;
      const address = (o.address ?? {}) as Record<string, unknown>;

      return {
        id: asText(o.id),
        orderNumber: asText(o.order_number) || asText(o.id) || "N/A",
        status: asText(o.status) || "pending",
        createdAt: asText(o.created_at),
        subtotalUSD: asNumber(o.subtotal_usd),
        shippingUSD: asNumber(o.shipping_usd),
        discountUSD: asNumber(o.discount_usd),
        totalUSD: asNumber(o.total_usd),
        promoCode: asText(o.promo_code),
        itemsCount,
        items: items.map((item: Record<string, unknown>) => ({
          productId: asText(item.productId),
          name: asText(item.name),
          quantity: asNumber(item.quantity),
          unitPriceUSD: asNumber(item.unitPriceUSD),
          lineTotalUSD: asNumber(item.lineTotalUSD),
        })),
        invoice: {
          invoiceNumber: asText(invoice.invoiceNumber),
          issuedAt: asText(invoice.issuedAt),
          paymentStatus: asText(invoice.paymentStatus) || "pending",
        },
        user: {
          id: userId,
          fullName: userInfo.fullName,
          email: userInfo.email,
        },
        address: {
          fullName: asText(address.fullName),
          phone: asText(address.phone),
          line1: asText(address.line1),
          city: asText(address.city),
          state: asText(address.state),
          postalCode: asText(address.postalCode),
          country: asText(address.country),
        },
      };
    });

    const totalOrders = rows.length;
    const revenueUSD = rows.reduce((sum, x) => sum + x.totalUSD, 0);
    const pendingOrders = rows.filter((x) => x.status.toLowerCase() === "pending").length;

    return json({
      ok: true,
      metrics: { totalOrders, pendingOrders, revenueUSD },
      orders: rows,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to load admin orders";
    return json({ error: message }, 500);
  }
}

export async function PATCH(req: Request) {
  try {
    const admin = await requireAdmin(req);
    if (!admin.ok) return admin.res;

    const body = (await req.json().catch(() => null)) as
      | { orderId?: unknown; status?: unknown }
      | null;

    const orderId = asText(body?.orderId);
    const status = normalizeStatus(body?.status);

    if (!orderId || !status) {
      return json({ error: "orderId and valid status are required" }, 400);
    }

    // Match the previous status on write so concurrent requests cannot both
    // report the same transition from a stale read.
    for (let attempt = 0; attempt < 3; attempt++) {
      const { data: existing, error: fetchError } = await supabaseAdmin
        .from("orders").select("status, tracking_history").eq("id", orderId).single();
      if (fetchError || !existing) return json({ error: "Order not found" }, 404);

      const history: Array<{ status?: string }> = Array.isArray(existing.tracking_history) ? existing.tracking_history : [];
      const changed = normalizeStatus(existing.status) !== status;
      const trackingHistory = changed || history.at(-1)?.status !== status
        ? [...history, { status, at: new Date().toISOString(), note: "Updated by admin" }]
        : history;
      const patch = supabaseAdmin.from("orders")
        .update({ status, tracking_history: trackingHistory }).eq("id", orderId);
      const { data: updated, error: updateError } = await (existing.status === null
        ? patch.is("status", null)
        : patch.eq("status", existing.status)).select("*").maybeSingle();
      if (updateError) throw updateError;
      if (!updated) continue;

      if (changed && updated.user_id) {
        after(async () => {
          try {
            const orderNumber = asText(updated.order_number) || orderId;
            const statusLabel = status === "processing" ? "being processed" : status;
            await notifyUser(updated.user_id, {
              kind: "order",
              title: "Your order status changed",
              body: shortenNotificationText(`Order ${orderNumber} is ${statusLabel}.`, 240),
              url: `/orders/${encodeURIComponent(orderId)}`,
              image_url: null,
              data: { order_id: orderId, order_number: orderNumber, status },
            });
          } catch {
            console.error("Order notification failed");
          }
        });
      }
      return json({ ok: true, order: updated });
    }
    return json({ error: "The order changed while you were editing it. Try again." }, 409);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to update order status";
    return json({ error: message }, 500);
  }
}
