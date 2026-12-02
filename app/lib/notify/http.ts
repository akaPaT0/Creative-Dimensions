import "server-only";
import { NextResponse } from "next/server";
import { readBoundedBody } from "@/app/lib/security/request-body";

export async function notificationBody(req: Request, maxBytes = 8192): Promise<unknown> {
  const bytes = await readBoundedBody(req, maxBytes);
  if (!bytes) return null;
  try {
    return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
  } catch {
    return null;
  }
}

export function notificationError(status: number, message: string) {
  return NextResponse.json({ error: message }, { status, headers: { "Cache-Control": "no-store" } });
}

export function notificationUnavailable(operation: string, error: unknown) {
  const code = (error as { code?: string } | null)?.code;
  console.error("Notification request failed", operation, code ?? "");
  return notificationError(503, "Notifications are temporarily unavailable.");
}
