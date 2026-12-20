import { loadPromos } from "@/app/lib/supabase/promo-store";
import { createHash } from "node:crypto";
import { readBoundedBody } from "@/app/lib/security/request-body";
import { enforceRateLimits } from "@/app/lib/security/rate-limiter";
import { after, NextResponse } from "next/server";
import { getProductsFromDb } from "@/app/lib/products-db";
import { isLebanon } from "@/app/lib/delivery";
import { telegramNotify, telegramSendDocument, telegramSendPhoto } from "@/app/lib/telegram";
import { generateInvoicePdf } from "@/app/lib/invoicePdf";
import { legacyOrderPreviewPath, signCustomerFile, storeCustomerFile } from "@/app/lib/supabase/customer-files";
import sharp from "sharp";
import {
  applyPromoRule,
  normalizePromoCode,
} from "@/app/lib/promocodes";
import { requireSupabaseUser } from "@/app/lib/supabase/auth-server";
import { supabaseAdmin } from "@/app/lib/supabase/admin";
import {
  describeCustomization,
  parseCustomization,
  type CartCustomization,
} from "@/app/lib/cart-items";
import { findPriceOption } from "@/app/lib/product-options";
import { validatePersonalizationText } from "@/app/lib/product-personalization";
import { analyticsIdsFromRequest, recordOrderPlaced } from "@/app/lib/analytics/server";
import { notifyShopAdminOfOrder } from "@/app/lib/notify/admin-orders";
import { slugify } from "@/app/lib/product-url";
import { APP_PROMO, appPromoDiscountUSD, isAppPromoClient } from "@/app/lib/app-promo";

type OrderRequestItem = {
  productId: string;
  quantity: number;
  previewImageUrl?: string;
  customization?: CartCustomization;
};

type Address = {
  id: string;
  label: string;
  fullName: string;
  phone: string;
  line1: string;
  line2: string;
  city: string;
  state: string;
  postalCode: string;
  country: string;
  isDefault: boolean;
  createdAt: string;
  updatedAt: string;
};

type OrderRecord = {
  id: string;
  orderNumber: string;
  userId: string;
  status: string;
  createdAt: string;
  shippingUSD: number;
  subtotalUSD: number;
  discountUSD: number;
  totalUSD: number;
  promoCode?: string;
  invoice: {
    invoiceNumber: string;
    issuedAt: string;
    paymentStatus: "pending" | "paid" | "failed" | "refunded";
  };
  trackingHistory: Array<{
    status: string;
    at: string;
    note?: string;
  }>;
  address: Address;
  items: Array<{
    productId: string;
    name: string;
    quantity: number;
    unitPriceUSD: number;
    lineTotalUSD: number;
    previewImageUrl?: string;
    previewAsset?: string;
    customizationSummary?: string;
    /** Chosen priced option, e.g. "Full set of 5". */
    option?: string;
    /** Text to print, e.g. { label: "Name", text: "Emma" }. */
    personalization?: { label: string; text: string };
    customizationSlots?: Array<{
      slot: string;
      label: string;
      filamentId: string;
      filamentLabel: string;
      colorValue: string;
    }>;
  }>;
};

// ─── Supabase row ↔ OrderRecord helpers ────────────────────────────────────

function rowToOrder(row: Record<string, unknown>): OrderRecord {
  return {
    id: String(row.id ?? ""),
    orderNumber: String(row.order_number ?? ""),
    userId: String(row.user_id ?? ""),
    status: String(row.status ?? "pending"),
    createdAt: String(row.created_at ?? ""),
    shippingUSD: Number(row.shipping_usd ?? 0),
    subtotalUSD: Number(row.subtotal_usd ?? 0),
    discountUSD: Number(row.discount_usd ?? 0),
    totalUSD: Number(row.total_usd ?? 0),
    promoCode: row.promo_code ? String(row.promo_code) : undefined,
    invoice: (row.invoice as OrderRecord["invoice"]) ?? {
      invoiceNumber: "",
      issuedAt: "",
      paymentStatus: "pending",
    },
    trackingHistory: Array.isArray(row.tracking_history) ? row.tracking_history : [],
    address: (row.address as Address) ?? ({} as Address),
    items: Array.isArray(row.items) ? row.items : [],
  };
}

function orderToRow(order: OrderRecord, userId: string) {
  return {
    id: order.id,
    order_number: order.orderNumber,
    user_id: userId,
    status: order.status,
    created_at: order.createdAt,
    shipping_usd: order.shippingUSD,
    subtotal_usd: order.subtotalUSD,
    discount_usd: order.discountUSD,
    total_usd: order.totalUSD,
    promo_code: order.promoCode ?? null,
    invoice: order.invoice,
    tracking_history: order.trackingHistory,
    address: order.address,
    items: order.items,
  };
}

function asText(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

// Sanity limits so one account can't flood the shop with junk orders.
const MAX_QUANTITY_PER_ITEM = 100;
const MAX_LINES_PER_ORDER = 40;
const MAX_CHECKOUT_BYTES = 4 * 1024 * 1024;
const UUID = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;

function asPositiveInt(value: unknown) {
  if (typeof value !== "number" || !Number.isFinite(value)) return 1;
  return Math.max(1, Math.floor(value));
}

function safePreviewUrl(value: unknown) {
  const raw = asText(value);
  // Larger values are accepted only as bounded image data for server processing.
  return raw.length <= 1000 || /^data:image\/(png|jpeg|webp);base64,/i.test(raw) ? raw : "";
}

function normalizeItems(raw: unknown): OrderRequestItem[] {
  if (!Array.isArray(raw)) return [];
  const out: OrderRequestItem[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== "object") continue;
    const row = entry as Record<string, unknown>;
    const productId = asText(row.productId);
    const quantity = asPositiveInt(row.quantity);
    if (!productId) continue;
    // Raw text the customer typed is kept so it can be checked against the product's limit.
    const rawPersonalization =
      row.customization && typeof row.customization === "object"
        ? (row.customization as { personalization?: { text?: unknown } }).personalization?.text
        : undefined;
    const parsed = parseCustomization(row.customization);
    const customization: CartCustomization | undefined = parsed
      ? {
          summary: parsed.summary.trim().slice(0, 300),
          slots: parsed.slots.slice(0, 12).map((s) => ({
            slot: s.slot.trim().slice(0, 60),
            label: s.label.trim().slice(0, 80),
            filamentId: s.filamentId.trim().slice(0, 80),
            filamentLabel: s.filamentLabel.trim().slice(0, 80),
            colorValue: s.colorValue.trim().slice(0, 40),
          })),
          ...(parsed.option ? { option: parsed.option } : {}),
          ...(typeof rawPersonalization === "string"
            ? { personalization: { label: "", text: rawPersonalization } }
            : {}),
        }
      : undefined;
    out.push({
      productId,
      quantity,
      previewImageUrl: safePreviewUrl(row.previewImageUrl) || undefined,
      customization,
    });
  }
  return out;
}

function normalizeAddresses(raw: unknown): Address[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((x): x is Record<string, unknown> => !!x && typeof x === "object")
    .map((x) => ({
      id: asText(x.id),
      label: asText(x.label),
      fullName: asText(x.fullName),
      phone: asText(x.phone),
      line1: asText(x.line1),
      line2: asText(x.line2),
      city: asText(x.city),
      state: asText(x.state),
      postalCode: asText(x.postalCode),
      country: asText(x.country),
      isDefault: x.isDefault === true,
      createdAt: asText(x.createdAt),
      updatedAt: asText(x.updatedAt),
    }))
    .filter((x) => x.id && x.fullName && x.line1 && x.city);
}

function fmtMoney(value: number) {
  return `$${value.toFixed(2)}`;
}

function fmtDate(value: string) {
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return new Intl.DateTimeFormat("en-US", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(d);
}

function getProductPreviewImage(product: { images?: string[]; image?: string }, selected?: string) {
  const photos = product.images ?? [];
  if (selected && photos.includes(selected)) return selected;
  return photos[0] || product.image || "";
}

function parseDataImageUrl(raw: string) {
  if (raw.length > 1_400_000) return null;
  const match = raw.match(/^data:image\/(?:png|jpeg|webp);base64,([A-Za-z0-9+/=]+)$/i);
  return match ? Buffer.from(match[1], "base64") : null;
}

async function attachPrivatePreviews(order: OrderRecord, items: OrderRequestItem[]) {
  for (const [index, item] of order.items.entries()) {
    const raw = items[index]?.previewImageUrl;
    if (!item.customizationSummary || !raw?.startsWith("data:")) continue;
    const input = parseDataImageUrl(raw);
    if (!input?.length || input.length > 1024 * 1024) continue;
    try {
      const bytes = await sharp(input, { limitInputPixels: 2_000_000 })
        .rotate().resize({ width: 900, height: 900, fit: "inside", withoutEnlargement: true })
        .webp({ quality: 82 }).toBuffer();
      const path = "order-previews/" + order.id + "-" + index + ".webp";
      await storeCustomerFile(path, bytes, "image/webp");
      item.previewAsset = path;
    } catch {
      console.error("Could not store a private order preview");
    }
  }
  if (order.items.some((item) => item.previewAsset)) {
    const { error } = await supabaseAdmin.from("orders").update({ items: order.items }).eq("id", order.id).eq("user_id", order.userId);
    if (error) console.error("Could not save private order preview references");
  }
}

async function presentOrder(order: OrderRecord) {
  const items = await Promise.all(order.items.map(async ({ previewAsset, ...item }) => {
    const legacyPath = legacyOrderPreviewPath(item.previewImageUrl || "");
    const path = previewAsset || legacyPath;
    if (!path) return item;
    const signed = await signCustomerFile(path, 900);
    return { ...item, previewImageUrl: signed ?? (legacyPath ? undefined : item.previewImageUrl) };
  }));
  return { ...order, items };
}

async function notifyOrderTelegram(params: {
  userId: string;
  customerEmail: string;
  order: OrderRecord;
}) {
  const { userId, customerEmail, order } = params;
  const customerName = order.address.fullName || "Customer";

  const lines = [
    `New order placed: ${order.orderNumber}`,
    `Invoice: ${order.invoice.invoiceNumber}`,
    `Date: ${fmtDate(order.createdAt)}`,
    `Customer: ${customerName}`,
    `Email: ${customerEmail || "N/A"}`,
    `Phone: ${order.address.phone || "N/A"}`,
    `Address: ${order.address.line1}${order.address.line2 ? `, ${order.address.line2}` : ""}, ${order.address.city}${order.address.state ? `, ${order.address.state}` : ""}${order.address.postalCode ? ` ${order.address.postalCode}` : ""}, ${order.address.country}`,
    `Items: ${order.items.length}`,
    ...order.items.map(
      (item) =>
        `- ${item.name} x${item.quantity} (${fmtMoney(item.unitPriceUSD)}) = ${fmtMoney(item.lineTotalUSD)}${item.customizationSummary ? ` | ${item.customizationSummary}` : ""}`
    ),
    `Subtotal: ${fmtMoney(order.subtotalUSD)}`,
    `Discount: -${fmtMoney(order.discountUSD)}`,
    `Shipping: ${fmtMoney(order.shippingUSD)}`,
    `Total: ${fmtMoney(order.totalUSD)}`,
    `Promo: ${order.promoCode || "None"}`,
    `Status: ${order.status}`,
    `Payment: ${order.invoice.paymentStatus}`,
    `User ID: ${userId}`,
    `Order ID: ${order.id}`,
  ];

  await telegramNotify(lines.join("\n"));

  const customizedItems = order.items.filter(
    (item) => item.customizationSummary && item.previewImageUrl
  );
  for (const item of customizedItems) {
    try {
      await telegramSendPhoto({
        photoUrl: item.previewImageUrl || "",
        caption: [
          `Custom item preview`,
          `Order: ${order.orderNumber}`,
          `Item: ${item.name} x${item.quantity}`,
          `Details: ${item.customizationSummary}`,
        ].join("\n"),
      });
    } catch {
      // continue sending remaining attachments and invoice
    }
  }

  const pdfBytes = generateInvoicePdf({
    invoiceNumber: order.invoice.invoiceNumber,
    orderNumber: order.orderNumber,
    issuedAt: order.invoice.issuedAt || order.createdAt,
    orderStatus: order.status,
    paymentStatus: order.invoice.paymentStatus,
    customerName,
    customerEmail: customerEmail || undefined,
    customerPhone: order.address.phone || undefined,
    addressLines: [
      order.address.fullName,
      order.address.line1,
      order.address.line2,
      `${order.address.city}${order.address.state ? `, ${order.address.state}` : ""}${
        order.address.postalCode ? ` ${order.address.postalCode}` : ""
      }`,
      order.address.country,
    ],
    promoCode: order.promoCode,
    subtotalUSD: order.subtotalUSD,
    discountUSD: order.discountUSD,
    shippingUSD: order.shippingUSD,
    totalUSD: order.totalUSD,
    items: order.items.map((item) => ({
      name: item.customizationSummary ? `${item.name} (${item.customizationSummary})` : item.name,
      quantity: item.quantity,
      unitPriceUSD: item.unitPriceUSD,
      lineTotalUSD: item.lineTotalUSD,
    })),
  });

  await telegramSendDocument({
    filename: `${order.invoice.invoiceNumber || order.orderNumber}.pdf`,
    bytes: pdfBytes,
    caption: `Invoice ${order.invoice.invoiceNumber} | Order ${order.orderNumber} | Total ${fmtMoney(
      order.totalUSD
    )}`,
  });
}

// ─── Route handlers ─────────────────────────────────────────────────────────

export async function GET(req: Request) {
  const auth = await requireSupabaseUser(req);
  if ("response" in auth) return auth.response;

  const { data, error } = await supabaseAdmin
    .from("orders")
    .select("*")
    .eq("user_id", auth.userId)
    .order("created_at", { ascending: false });

  if (error) {
    console.error("Loading orders failed:", error);
    return NextResponse.json({ error: "Could not load your orders. Please try again." }, { status: 500 });
  }

  const orders = await Promise.all((data ?? []).map((row) => presentOrder(rowToOrder(row))));
  return NextResponse.json({ orders }, { headers: { "Cache-Control": "private, no-store" } });
}

export async function POST(req: Request) {
  const auth = await requireSupabaseUser(req);
  if ("response" in auth) return auth.response;
  const { userId } = auth;

  const key = req.headers.get("idempotency-key")?.trim() || "";
  if (!UUID.test(key)) return NextResponse.json({ error: "Refresh checkout and try again." }, { status: 400 });

  const bytes = await readBoundedBody(req, MAX_CHECKOUT_BYTES);
  if (!bytes) return NextResponse.json({ error: "This cart is too large to submit online." }, { status: 413 });
  const digest = createHash("sha256").update(bytes).digest("hex");
  const { data: prior, error: priorError } = await supabaseAdmin.from("orders")
    .select("*").eq("user_id", userId).eq("cd_idempotency_key", key).maybeSingle();
  if (priorError) return NextResponse.json({ error: "Checkout is temporarily unavailable." }, { status: 503 });
  if (prior) {
    if (prior.cd_request_digest !== digest) return NextResponse.json({ error: "This checkout request was already used." }, { status: 409 });
    return NextResponse.json({ ok: true, order: await presentOrder(rowToOrder(prior)) }, { headers: { "Cache-Control": "private, no-store" } });
  }
  const attemptLimit = await enforceRateLimits(["checkout:attempts", userId, 20, 600]);
  if (attemptLimit) return attemptLimit;

  const body = await new Response(bytes).json().catch(() => null) as
    | { items?: unknown; addressId?: string; promoCode?: string; expectedTotalUSD?: unknown }
    | null;

  const items = normalizeItems(body?.items);
  const addressId = asText(body?.addressId);
  const promoCode = normalizePromoCode(body?.promoCode);

  if (items.length === 0) {
    return NextResponse.json({ error: "Cart is empty" }, { status: 400 });
  }
  if (items.length > MAX_LINES_PER_ORDER) {
    return NextResponse.json(
      { error: "That's a very large order. Please contact us on WhatsApp to arrange it." },
      { status: 400 }
    );
  }
  if (items.some((item) => item.quantity > MAX_QUANTITY_PER_ITEM)) {
    return NextResponse.json(
      {
        error: `You can order up to ${MAX_QUANTITY_PER_ITEM} of each item online. For bigger quantities, contact us on WhatsApp.`,
      },
      { status: 400 }
    );
  }

  const { data: addressRows, error: addressError } = await supabaseAdmin
    .from("user_addresses")
    .select("*")
    .eq("user_id", userId);

  if (addressError) {
    console.error("Loading addresses for order failed:", addressError);
    return NextResponse.json({ error: "Could not create order. Please try again." }, { status: 500 });
  }

  const addresses = normalizeAddresses(
    (addressRows ?? []).map((row) => ({
      id: row.id,
      label: row.label,
      fullName: row.full_name,
      phone: row.phone,
      line1: row.line1,
      line2: row.line2,
      city: row.city,
      state: row.state,
      postalCode: row.postal_code,
      country: row.country,
      isDefault: row.is_default,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    }))
  );
  if (addresses.length === 0) {
    return NextResponse.json({ error: "No shipping address found" }, { status: 400 });
  }

  // A chosen address must still exist: never send the order somewhere else instead.
  const address = addressId
    ? addresses.find((x) => x.id === addressId)
    : addresses.find((x) => x.isDefault) ?? addresses[0];

  if (!address) {
    return NextResponse.json(
      { error: "That delivery address no longer exists. Choose another address and try again." },
      { status: 400 }
    );
  }
  if (!isLebanon(address.country)) {
    return NextResponse.json(
      { error: "We only deliver in Lebanon for now. Choose an address in Lebanon." },
      { status: 400 }
    );
  }

  // Always price from the live catalogue, never the cache.
  const products = await getProductsFromDb();
  if (products.length === 0) {
    return NextResponse.json({ error: "Checkout is temporarily unavailable. Please try again." }, { status: 503 });
  }
  const byId = new Map(products.filter((product) => product.available !== false).map((p) => [String(p.id), p]));
  if (items.some((item) => !byId.has(item.productId))) {
    return NextResponse.json(
      { error: "An item in your cart is no longer available. Please remove it and try again." },
      { status: 400 }
    );
  }
  // Prices, options and personalisation are checked against the product here;
  // the browser's copy is never trusted for any of them.
  const resolvedItems: OrderRecord["items"] = [];
  for (const item of items) {
    const product = byId.get(item.productId);
    if (!product) {
      throw new Error(`Product not found: ${item.productId}`);
    }

    let unitPriceUSD = product.priceUSD;
    let option: string | undefined;
    if (product.priceOptions?.length) {
      const chosen = findPriceOption(product, item.customization?.option?.label);
      if (!chosen) {
        return NextResponse.json(
          { error: `Please choose an option for ${product.name} in your cart.` },
          { status: 400 }
        );
      }
      unitPriceUSD = chosen.priceUSD;
      option = chosen.label;
    }

    let personalization: { label: string; text: string } | undefined;
    if (product.personalization) {
      const result = validatePersonalizationText(
        product.personalization,
        item.customization?.personalization?.text
      );
      if ("error" in result) {
        return NextResponse.json({ error: `${product.name}: ${result.error}` }, { status: 400 });
      }
      if (result.text) personalization = { label: product.personalization.label, text: result.text };
    }

    const slots = item.customization?.slots ?? [];
    const customizationSummary = describeCustomization({
      summary: slots.length ? item.customization?.summary ?? "" : "",
      slots,
      ...(option ? { option: { label: option } } : {}),
      ...(personalization ? { personalization } : {}),
    });

    resolvedItems.push({
      productId: item.productId,
      name: product.name,
      quantity: item.quantity,
      unitPriceUSD,
      lineTotalUSD: unitPriceUSD * item.quantity,
      previewImageUrl: getProductPreviewImage(product, item.previewImageUrl),
      customizationSummary: customizationSummary || undefined,
      ...(option ? { option } : {}),
      ...(personalization ? { personalization } : {}),
      customizationSlots: slots.length ? slots : undefined,
    });
  }

  const subtotalUSD = resolvedItems.reduce((sum, x) => sum + x.lineTotalUSD, 0);
  const baseShippingUSD = subtotalUSD > 0 ? 5 : 0;

  let promoRecords: Awaited<ReturnType<typeof loadPromos>> = [];
  if (promoCode) {
    try {
      promoRecords = await loadPromos();
    } catch {
      return NextResponse.json({ error: "Promo codes are temporarily unavailable. Please try again." }, { status: 503 });
    }
  }

  let discountUSD = 0;
  let shippingUSD = baseShippingUSD;
  let appliedPromoCode = "";
  try {
    const promoResult = applyPromoRule({
      subtotalUSD,
      shippingUSD: baseShippingUSD,
      promoCode,
      records: promoRecords,
    });
    discountUSD = promoResult.discountUSD;
    shippingUSD =
      promoResult.shippingOverrideUSD === null
        ? baseShippingUSD
        : promoResult.shippingOverrideUSD;
    appliedPromoCode = promoResult.appliedCode;
  } catch (error) {
    const message = error instanceof Error ? error.message : "Invalid promo code";
    return NextResponse.json({ error: message }, { status: 400 });
  }

  // App-only discount (off until APP_PROMO.enabled). Decided here on the server so
  // the website can't claim it. It doesn't stack with a promo code: the customer gets
  // whichever saves more. Items only, never the delivery fee. See AGENTS.md.
  if (isAppPromoClient(req.headers)) {
    const appDiscountUSD = appPromoDiscountUSD(subtotalUSD);
    const codeSavingUSD = discountUSD + (baseShippingUSD - shippingUSD);
    if (appDiscountUSD > 0 && appDiscountUSD >= codeSavingUSD) {
      discountUSD = appDiscountUSD;
      shippingUSD = baseShippingUSD;
      appliedPromoCode = APP_PROMO.code;
    }
  }

  const totalUSD = subtotalUSD - discountUSD + shippingUSD;

  // The app sends the total it showed. If prices changed since, ask the customer to confirm the new one.
  const expected = body?.expectedTotalUSD;
  if (typeof expected === "number" && Number.isFinite(expected)
      && Math.round(expected * 100) !== Math.round(totalUSD * 100)) {
    return NextResponse.json(
      {
        error: `Prices have changed since you added these items. Your new total is $${totalUSD.toFixed(2)}. Tap Place order to confirm.`,
        code: "price_changed",
        totalUSD,
      },
      { status: 409, headers: { "Cache-Control": "private, no-store" } }
    );
  }

  const createdAt = new Date().toISOString();

  const order: OrderRecord = {
    id: `ORD-${crypto.randomUUID()}`,
    orderNumber: "",
    userId,
    status: "pending",
    createdAt,
    shippingUSD,
    subtotalUSD,
    discountUSD,
    totalUSD,
    promoCode: appliedPromoCode || undefined,
    invoice: {
      invoiceNumber: "",
      issuedAt: createdAt,
      paymentStatus: "pending",
    },
    trackingHistory: [
      {
        status: "pending",
        at: createdAt,
        note: "Order created",
      },
    ],
    address,
    items: resolvedItems,
  };

  const { data, error } = await supabaseAdmin.rpc("cd_place_order", {
    p_user_id: userId, p_key: key, p_digest: digest, p_order: orderToRow(order, userId),
  });
  if (error || !data) {
    console.error("Checkout transaction failed", error?.code);
    return NextResponse.json({ error: "Could not create order. Please try again." }, { status: 503 });
  }
  if (data.status === "conflict") return NextResponse.json({ error: "This checkout request was already used." }, { status: 409 });
  if (data.status === "limited") {
    return NextResponse.json(
      { error: "You've placed several orders in a short time. Please wait or contact us on WhatsApp." },
      { status: 429, headers: { "Retry-After": String(data.retryAfter) } }
    );
  }
  const placed = rowToOrder(data.order);
  if (data.status === "created") {
    // Analytics: after the response, never blocking or failing the order.
    const analyticsIds = analyticsIdsFromRequest(req);
    const requestHeaders = new Headers(req.headers);
    after(() =>
      recordOrderPlaced({
        headers: requestHeaders,
        ids: analyticsIds,
        userId,
        orderId: placed.id,
        orderNumber: placed.orderNumber,
        totalUSD: placed.totalUSD,
        items: placed.items.map((item) => {
          const product = byId.get(String(item.productId));
          return { productId: String(item.productId), slug: product ? slugify(String(product.slug)) : null, qty: item.quantity };
        }),
      })
    );
    // A successful checkout gets one alert, even if the client retries with the
    // same idempotency key. Push must not wait on previews, invoices or Telegram.
    after(async () => {
      try {
        await notifyShopAdminOfOrder(placed.id);
      } catch {
        console.error("Order placed but admin notification failed");
      }
    });
    after(async () => {
      try {
        await attachPrivatePreviews(placed, items);
        const view = await presentOrder(placed);
        await notifyOrderTelegram({ userId, customerEmail: auth.email, order: view });
      } catch {
        console.error("Order placed but post-checkout work failed");
      }
    });
  }
  return NextResponse.json({ ok: true, order: await presentOrder(placed) }, { headers: { "Cache-Control": "private, no-store" } });
}
