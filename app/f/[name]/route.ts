import { NextResponse } from "next/server";
import { requireSupabaseAdmin } from "@/app/lib/supabase/auth-server";
import { signCustomerFile } from "@/app/lib/supabase/customer-files";

const LEGACY_NAME = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,127}$/;
const PRIVATE_HEADERS = { "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer" };

export async function GET(req: Request, context: { params: Promise<{ name: string }> }) {
  const auth = await requireSupabaseAdmin(req);
  if ("response" in auth) return auth.response;

  const { name } = await context.params;
  const url = LEGACY_NAME.test(name) && !name.includes("..") ? await signCustomerFile(`custom-requests/${name}`, 60, true) : null;
  if (!url) return NextResponse.json({ error: "File not found." }, { status: 404, headers: PRIVATE_HEADERS });
  return NextResponse.redirect(url, { status: 302, headers: PRIVATE_HEADERS });
}
