import { NextResponse } from "next/server";
import type { User } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { supabaseAdmin } from "@/app/lib/supabase/admin";

const TOKEN_COOKIE = "cd_supabase_token";

export type AuthResult =
  | { user: User; userId: string; email: string }
  | { response: NextResponse };

// Supabase answers 4xx for a bad, expired or deleted session. Anything else (a network
// failure, status 0 or a 5xx) is an outage: report it as such so clients keep the session.
function authFailure(error: unknown) {
  const status = (error as { status?: number } | null)?.status ?? 0;
  if (error && !(status >= 400 && status < 500)) {
    console.error("Supabase Auth unavailable", status);
    return NextResponse.json(
      { error: "Sign-in is temporarily unavailable. Please try again." },
      { status: 503, headers: { "Retry-After": "5", "Cache-Control": "no-store" } }
    );
  }
  return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
}

export async function requireSupabaseUser(req: Request): Promise<AuthResult> {
  const authHeader = req.headers.get("authorization") || "";
  const token =
    authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : await getCookieToken();

  if (!token) {
    return { response: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) };
  }

  if (!authHeader.startsWith("Bearer ") && !["GET", "HEAD", "OPTIONS"].includes(req.method)) {
    const origin = req.headers.get("origin");
    if (origin !== new URL(req.url).origin) {
      return { response: NextResponse.json({ error: "Forbidden" }, { status: 403 }) };
    }
  }
  const { data, error } = await supabaseAdmin.auth.getUser(token);
  if (error || !data.user) {
    return { response: authFailure(error) };
  }

  return {
    user: data.user,
    userId: data.user.id,
    email: data.user.email?.trim().toLowerCase() || "",
  };
}

export async function getSupabaseUserFromCookies(): Promise<AuthResult> {
  const token = await getCookieToken();
  if (!token) {
    return { response: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) };
  }

  const { data, error } = await supabaseAdmin.auth.getUser(token);
  if (error || !data.user) {
    return { response: authFailure(error) };
  }

  return {
    user: data.user,
    userId: data.user.id,
    email: data.user.email?.trim().toLowerCase() || "",
  };
}

export async function getCookieToken() {
  return (await cookies()).get(TOKEN_COOKIE)?.value || "";
}

export function isShopAdmin(user: User) {
  const adminId = process.env.CD_ADMIN_USER_ID?.trim();
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  return Boolean(user.email_confirmed_at && email && user.email?.trim().toLowerCase() === email
    && (adminId ? user.id === adminId : process.env.NODE_ENV !== "production"));
}

export async function requireSupabaseAdmin(req: Request) {
  const result = await requireSupabaseUser(req);
  if ("response" in result) return result;

  if (!isShopAdmin(result.user)) {
    return {
      response: NextResponse.json({ isAdmin: false, error: "Forbidden" }, { status: 403 }),
    };
  }

  return result;
}

export async function requireSupabaseAdminFromCookies() {
  const result = await getSupabaseUserFromCookies();
  if ("response" in result) return result;

  if (!isShopAdmin(result.user)) {
    return {
      response: NextResponse.json({ error: "Forbidden" }, { status: 403 }),
    };
  }

  return result;
}
