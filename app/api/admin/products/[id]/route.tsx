import { after, NextResponse } from "next/server";
import { getProductsFromDb, saveProducts, setProductFlags, updateProduct } from "@/app/lib/products-db";
import { notifyLikers } from "@/app/lib/notify";
import { shortenNotificationText, type Notice } from "@/app/lib/notify/contract";
import { getProductPath } from "@/app/lib/product-url";
import type { Product } from "@/app/data/products";
import { deletePublicAssetByUrl, getStorageObjectFromPublicUrl, uploadPublicAsset } from "@/app/lib/supabase/storage";
import { requireSupabaseAdmin } from "@/app/lib/supabase/auth-server";
import { normalizeVariants } from "@/app/lib/product-variants";
import { normalizePersonalization } from "@/app/lib/product-personalization";
import { normalizePriceOptions } from "@/app/lib/product-options";

function json(res: unknown, status = 200) {
  return NextResponse.json(res, { status });
}

function normalizeSlug(s: string) {
  return s.trim().toLowerCase().replace(/\s+/g, "-");
}

function slugifyFolder(s: string) {
  return s
    .trim()
    .toLowerCase()
    .replace(/['"]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function guessImageExt(filename: string, mime: string) {
  const lower = filename.toLowerCase();
  if (lower.endsWith(".png") || mime === "image/png") return "png";
  if (lower.endsWith(".jpg") || lower.endsWith(".jpeg") || mime === "image/jpeg") return "jpg";
  if (lower.endsWith(".webp") || mime === "image/webp") return "webp";
  return "webp";
}

function isGlbFile(file: File) {
  const name = file.name.toLowerCase();
  const mime = (file.type || "").toLowerCase();
  return (
    name.endsWith(".glb") || mime === "model/gltf-binary" || mime === "application/octet-stream"
  );
}

function safeModelBaseName(slug: string, fallback: string) {
  const normalized = slugifyFolder(slug);
  if (normalized) return normalized;
  const fb = slugifyFolder(fallback);
  return fb || "model";
}

function parseStringArray(raw: string) {
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return null;
    const out = parsed.map((x) => (typeof x === "string" ? x.trim() : "")).filter(Boolean);
    return out;
  } catch {
    return null;
  }
}

async function safeDelete(url: string) {
  if (!url) return;
  try {
    await deletePublicAssetByUrl(url);
  } catch {
    // ignore delete failures
  }
}

export async function PUT(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const admin = await requireSupabaseAdmin(req);
    if ("response" in admin) return admin.response;

    const { id } = await ctx.params;
    const form = await req.formData();

    const name = String(form.get("name") || "").trim();
    const slugRaw = String(form.get("slug") || "").trim();
    const categoryRaw = String(form.get("category") || "").trim();
    const subCategoryRaw = String(form.get("subCategory") || "").trim();
    const priceUSDStr = String(form.get("priceUSD") || "").trim();
    const description = String(form.get("description") || "").trim();
    const isNew = String(form.get("isNew") || "false") === "true";
    const featured = String(form.get("featured") || "false") === "true";
    const imagesOrderRaw = String(form.get("imagesOrder") || "").trim();
    const imageFiles = form.getAll("images") as File[];
    const model = form.get("model");
    const variantsRaw = form.get("variants");
    const personalizationRaw = form.get("personalization");
    const priceOptionsRaw = form.get("priceOptions");
    const availability = form.get("available");
    const modelFile = model instanceof File && model.size > 0 ? model : null;

    if (!name || !categoryRaw || !subCategoryRaw || !priceUSDStr || !description) {
      return json({ error: "Missing required fields" }, 400);
    }
    if (modelFile && !isGlbFile(modelFile)) return json({ error: "3D model must be a .glb file" }, 400);

    const priceUSD = Number(priceUSDStr);
    if (!Number.isFinite(priceUSD)) return json({ error: "priceUSD must be a number" }, 400);
    if (availability !== null && availability !== "true" && availability !== "false") {
      return json({ error: "available must be true or false" }, 400);
    }

    const slug = normalizeSlug(slugRaw || name);
    const category = slugifyFolder(categoryRaw);
    const subCategory = slugifyFolder(subCategoryRaw);
    const modelBase = safeModelBaseName(slug, id);

    const products = await getProductsFromDb();
    const idx = products.findIndex((p) => p.id === id);
    if (idx === -1) return json({ error: `Product not found: ${id}` }, 404);

    const prev = products[idx];
    const prevImages = Array.isArray(prev.images) ? prev.images : [];
    const prevModelUrl = prev.customizeColors?.modelUrl || "";
    const expiredAssets: string[] = [];

    let nextImages = prevImages;
    if (imageFiles.length > 0) {
      const uploaded: string[] = [];
      for (let i = 0; i < imageFiles.length; i++) {
        const file = imageFiles[i];
        const ext = guessImageExt(file.name, file.type);
        const assetPath = `${category}/${subCategory}/${slug}-${String(i + 1).padStart(3, "0")}.${ext}`;
        const result = await uploadPublicAsset({
          path: assetPath,
          file,
          contentType: file.type || undefined,
        });
        // ?v= gives a replaced photo a new address, so cached resized copies are never reused.
        uploaded.push(`${result}?v=${Date.now()}`);
      }
      // New photos often reuse the old file names; never delete a file we just uploaded.
      const uploadedPaths = new Set(uploaded.map((url) => getStorageObjectFromPublicUrl(url)?.path));
      for (const oldUrl of prevImages) {
        if (!uploadedPaths.has(getStorageObjectFromPublicUrl(oldUrl)?.path)) expiredAssets.push(oldUrl);
      }
      nextImages = uploaded;
    } else if (imagesOrderRaw) {
      const ordered = parseStringArray(imagesOrderRaw);
      if (!ordered) return json({ error: "imagesOrder must be valid JSON array of strings" }, 400);
      const prevSet = new Set(prevImages);
      for (const url of ordered) {
        if (!prevSet.has(url)) return json({ error: `imagesOrder contains unknown image: ${url}` }, 400);
      }
      const removed = prevImages.filter((x) => !ordered.includes(x));
      expiredAssets.push(...removed);
      nextImages = ordered;
    }

    let nextCustomizeColors = prev.customizeColors;
    if (modelFile) {
      const modelPath = `models/${category}/${subCategory}/${modelBase}.glb`;
      const uploaded = await uploadPublicAsset({
        path: modelPath,
        file: modelFile,
        contentType: "model/gltf-binary",
      });
      if (prevModelUrl && prevModelUrl !== uploaded) expiredAssets.push(prevModelUrl);
      nextCustomizeColors = {
        modelUrl: uploaded,
        defaultHexes:
          prev.customizeColors?.defaultHexes && prev.customizeColors.defaultHexes.length
            ? prev.customizeColors.defaultHexes
            : ["#ffffff"],
        slotLabels: prev.customizeColors?.slotLabels,
      };
    }

    // Colours point at image URLs. New uploads replace every image, so old
    // colour links no longer apply unless the form sends fresh ones.
    const nextVariants =
      typeof variantsRaw === "string"
        ? normalizeVariants(variantsRaw, nextImages)
        : imageFiles.length > 0
          ? []
          : normalizeVariants(prev.variants ?? [], nextImages);

    // "off" switches it off; a JSON object turns it on; absent keeps what's stored.
    let nextPersonalization = prev.personalization;
    if (personalizationRaw === "off") {
      nextPersonalization = null;
    } else if (typeof personalizationRaw === "string" && personalizationRaw) {
      nextPersonalization = normalizePersonalization(personalizationRaw);
      if (!nextPersonalization) return json({ error: "Invalid personalisation settings" }, 400);
    }

    // "[]" removes the options; absent keeps what's stored.
    let nextPriceOptions = prev.priceOptions;
    if (typeof priceOptionsRaw === "string" && priceOptionsRaw) {
      const parsed = normalizePriceOptions(priceOptionsRaw);
      nextPriceOptions = parsed.length ? parsed : null;
    }

    const updated: Product = {
      ...prev,
      variants: nextVariants,
      personalization: nextPersonalization,
      priceOptions: nextPriceOptions,
      id,
      name,
      slug,
      category,
      subCategory,
      // With options, the base price is the cheapest one (used for "From $…", sorting and search results).
      priceUSD: nextPriceOptions?.length
        ? Math.min(...nextPriceOptions.map((o) => o.priceUSD))
        : priceUSD,
      description,
      // Preserve ordinary edits against databases where the migration is still pending.
      available: availability === null || (availability === "true" && prev.available === undefined)
        ? prev.available : availability === "true",
      isNew,
      featured,
      images: nextImages,
      ...(nextCustomizeColors ? { customizeColors: nextCustomizeColors } : {}),
    };

    if (!await updateProduct(updated, prev)) {
      return json({ error: "The product changed while you were editing it. Reopen it and try again." }, 409);
    }
    for (const url of expiredAssets) await safeDelete(url);
    const notices: Notice[] = [];
    const productDetails = {
      url: getProductPath(updated), image_url: null, data: { product_id: id, slug: updated.slug },
    };
    if (prev.available === false && updated.available === true) {
      notices.push({ ...productDetails, kind: "back_in_stock", title: "Back in stock",
        body: shortenNotificationText(`${updated.name} is available again.`, 240) });
    }
    if (updated.priceUSD < prev.priceUSD) {
      notices.push({ ...productDetails, kind: "price_drop", title: "Price drop",
        body: shortenNotificationText(`${updated.name} now starts at $${updated.priceUSD.toFixed(2)}.`, 240) });
    }
    if (notices.length) after(async () => {
      for (const notice of notices) {
        try {
          await notifyLikers(id, notice);
        } catch {
          console.error("Product notification failed", notice.kind);
        }
      }
    });

    return json({ ok: true, product: updated });
  } catch (error) {
    const message = error instanceof Error
        ? error.message
        : error && typeof error === "object" && "message" in error
          ? String((error as { message: unknown }).message)
          : "Unknown error";
    return json({ error: message }, 500);
  }
}

// Quick toggle from the product list: only isNew / featured change.
export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const admin = await requireSupabaseAdmin(req);
    if ("response" in admin) return admin.response;
    const { id } = await ctx.params;

    const body = (await req.json().catch(() => null)) as
      | { isNew?: unknown; featured?: unknown }
      | null;
    const flags: { isNew?: boolean; featured?: boolean } = {};
    if (typeof body?.isNew === "boolean") flags.isNew = body.isNew;
    if (typeof body?.featured === "boolean") flags.featured = body.featured;
    if (Object.keys(flags).length === 0) {
      return json({ error: "Send isNew and/or featured as true or false" }, 400);
    }

    const saved = await setProductFlags(id, flags);
    if (!saved) return json({ error: `Product not found: ${id}` }, 404);
    return json({ ok: true, ...saved });
  } catch (error) {
    const message = error instanceof Error
        ? error.message
        : error && typeof error === "object" && "message" in error
          ? String((error as { message: unknown }).message)
          : "Unknown error";
    return json({ error: message }, 500);
  }
}

export async function DELETE(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const admin = await requireSupabaseAdmin(_req);
    if ("response" in admin) return admin.response;
    const { id } = await ctx.params;

    const products = await getProductsFromDb(); // fresh read: saving deletes anything missing from this list
    const idx = products.findIndex((p) => p.id === id);
    if (idx === -1) return json({ error: `Product not found: ${id}` }, 404);

    const target = products[idx];
    const next = [...products];
    next.splice(idx, 1);
    await saveProducts(next);

    for (const url of target.images || []) await safeDelete(url);
    if (target.customizeColors?.modelUrl) await safeDelete(target.customizeColors.modelUrl);

    return json({ ok: true });
  } catch (error) {
    const message = error instanceof Error
        ? error.message
        : error && typeof error === "object" && "message" in error
          ? String((error as { message: unknown }).message)
          : "Unknown error";
    return json({ error: message }, 500);
  }
}

