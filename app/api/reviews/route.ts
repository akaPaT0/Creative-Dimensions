import { after, NextResponse } from "next/server";
import { enforceRateLimits, getClientIp } from "@/app/lib/security/rate-limiter";
import { verifyTurnstileToken } from "@/app/lib/security/turnstile";
import { parseReviewInput } from "@/app/lib/reviews";
import { randomUUID } from "node:crypto";
import { readBoundedBody } from "@/app/lib/security/request-body";
import { REVIEW_PHOTOS } from "@/app/lib/review-photos";
import { InvalidReviewPhoto, prepareReviewPhoto } from "@/app/lib/review-photo-processing";
import { fetchApprovedReviews, insertReview } from "@/app/lib/supabase/review-store";
import { uploadReviewPhotos } from "@/app/lib/supabase/review-photo-store";
import { telegramNotify } from "@/app/lib/telegram";
import { notifyShopAdminOfReview } from "@/app/lib/notify/admin-orders";

export const runtime = "nodejs";

function json(body: unknown, status = 200) {
  return NextResponse.json(body, { status });
}

export async function GET() {
  const headers = { "Cache-Control": "no-store" };
  try {
    return NextResponse.json({ reviews: await fetchApprovedReviews(200) }, { headers });
  } catch (error) {
    console.error("Loading public reviews failed:", error);
    return NextResponse.json({ error: "Reviews are temporarily unavailable." }, { status: 503, headers });
  }
}

export async function POST(req: Request) {
  try {
    const ip = getClientIp(req.headers);
    const limit = await enforceRateLimits(["review:requests", ip, 15, 600]);
    if (limit) return limit;
    const contentType = req.headers.get("content-type") ?? "";
    const mediaType = contentType.split(";")[0].trim().toLowerCase();
    const multipart = mediaType === "multipart/form-data";
    if (!multipart && mediaType !== "application/json") {
      return json({ error: "Invalid request." }, 400);
    }

    const bytes = await readBoundedBody(req, multipart ? REVIEW_PHOTOS.multipartBytes : 16_384);
    if (!bytes) return json({ error: "Review upload is too large. Try smaller photos." }, 413);
    const request = new Response(bytes, { headers: { "Content-Type": contentType } });
    const form = multipart ? await request.formData().catch(() => null) : null;
    const body = multipart
      ? form && Object.fromEntries([...form].filter(([key, value]) => key !== "photos" && typeof value === "string"))
      : await request.json().catch(() => null) as Record<string, unknown> | null;
    if (!body || typeof body !== "object") return json({ error: "Invalid request." }, 400);

    // Honeypot: real people never see or fill this field. Pretend success for bots.
    if (typeof body.website === "string" && body.website.trim()) return json({ ok: true });

    const parsed = parseReviewInput(body);
    if (!parsed.ok) return json({ error: parsed.error }, 400);

    const turnstileSecret = process.env.TURNSTILE_SECRET_KEY;
    const turnstileToken = typeof body.turnstileToken === "string" ? body.turnstileToken : "";
    const production = process.env.NODE_ENV === "production";
    if (production && (!turnstileSecret || /^[123]x0+AA$/.test(turnstileSecret))) {
      return json({ error: "Reviews are temporarily unavailable. Please try again later." }, 503);
    }
    if (turnstileSecret || turnstileToken) {
      const check = await verifyTurnstileToken(turnstileToken, ip, "review");
      if (!check.success) return json({ error: check.error || "Security check failed." }, 403);
    }

    const submissionLimit = await enforceRateLimits(["review:accepted", ip, 5, 1800]);
    if (submissionLimit) return submissionLimit;
    const files = form?.getAll("photos") ?? [];
    if (files.length > REVIEW_PHOTOS.count || files.some((file) => typeof file === "string")) {
      return json({ error: "Choose up to three product photos." }, 400);
    }

    if (files.length) {
      const photos = [];
      for (const file of files as File[]) photos.push(await prepareReviewPhoto(file));
      const id = randomUUID();
      await uploadReviewPhotos(id, photos);
      // The database cancels the cleanup reservation atomically with this insert.
      await insertReview(parsed.review, { id, count: photos.length });
    } else {
      await insertReview(parsed.review);
    }

    const r = parsed.review;
    // Push the owner's phone from the server (see notifyShopAdminOfReview): the
    // app's own background check can't be relied on once the app sits closed.
    after(async () => {
      try {
        await notifyShopAdminOfReview(r.rating);
      } catch {
        console.error("Review saved but admin notification failed");
      }
    });
    await telegramNotify(
      [
        `⭐ New review waiting for approval (${"★".repeat(r.rating)}${"☆".repeat(5 - r.rating)})`,
        `From: ${r.name}`,
        r.product ? `Product: ${r.product}` : "",
        r.orderRef ? `Order: ${r.orderRef}` : "",
        "",
        r.comment,
        "",
        "Approve it in Admin → Reviews.",
      ].filter((line, i, all) => line || all[i - 1]).join("\n")
    ).catch((err) => console.error("Review Telegram notify failed:", err));

    return json({ ok: true });
  } catch (error) {
    if (error instanceof InvalidReviewPhoto) return json({ error: error.message }, 400);
    console.error("Review submission failed:", error);
    return json({ error: "Could not save your review." }, 500);
  }
}
