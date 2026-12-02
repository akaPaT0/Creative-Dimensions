import "server-only";
import { sign } from "node:crypto";
import { buildFcmMessage, type PushPayload } from "./contract";

const OAUTH_URL = "https://oauth2.googleapis.com/token";
const SITE_ORIGIN = "https://www.creativedimensionslb.com";
type ServiceAccount = { project_id: string; client_email: string; private_key: string };
type AccessToken = { value: string; expiresAt: number };
let cached: AccessToken | undefined;
let pending: Promise<AccessToken> | undefined;

async function requestAccessToken(account: ServiceAccount): Promise<AccessToken> {
  const iat = Math.floor(Date.now() / 1000);
  const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");
  const header = encode({ alg: "RS256", typ: "JWT" });
  const claims = encode({
    iss: account.client_email,
    scope: "https://www.googleapis.com/auth/firebase.messaging",
    aud: OAUTH_URL,
    iat,
    exp: iat + 3600,
  });
  const unsigned = `${header}.${claims}`;
  const assertion = `${unsigned}.${sign("RSA-SHA256", Buffer.from(unsigned), account.private_key).toString("base64url")}`;
  const res = await fetch(OAUTH_URL, {
    method: "POST",
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion }),
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) throw new Error("FCM OAuth rejected");
  const result: { access_token?: string; expires_in?: number } = await res.json();
  if (typeof result.access_token !== "string" || !result.access_token) throw new Error("FCM OAuth token missing");
  return {
    value: result.access_token,
    expiresAt: Date.now() + 1000 * Math.min(3000, Math.max(1, (result.expires_in ?? 3600) - 60)),
  };
}

async function accessToken(account: ServiceAccount) {
  if (cached && cached.expiresAt > Date.now()) return cached.value;
  pending ??= requestAccessToken(account).then((token) => {
    cached = token;
    return token;
  }).finally(() => { pending = undefined; });
  return (await pending).value;
}

type FcmError = {
  status?: string;
  message?: string;
  details?: { errorCode?: string; fieldViolations?: { field?: string }[] }[];
};

export async function sendFcm(token: string, payload: PushPayload) {
  const encoded = process.env.FIREBASE_SERVICE_ACCOUNT;
  if (!encoded) return "skipped";
  try {
    const account: ServiceAccount = JSON.parse(Buffer.from(encoded, "base64").toString("utf8"));
    if (typeof account.project_id !== "string" || !/^[a-z0-9-]+$/.test(account.project_id)
      || !account.client_email || !account.private_key) return "failed";
    const access = await accessToken(account);
    const res = await fetch(`https://fcm.googleapis.com/v1/projects/${account.project_id}/messages:send`, {
      method: "POST",
      headers: { Authorization: `Bearer ${access}`, "Content-Type": "application/json" },
      body: JSON.stringify(buildFcmMessage(token, payload, SITE_ORIGIN)),
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(8000),
    });
    if (res.ok) return "sent";
    if (res.status === 401 && cached?.value === access) cached = undefined;
    const { error }: { error?: FcmError } = await res.json().catch(() => ({}));
    const details = error?.details ?? [];
    if (error?.status === "UNREGISTERED" || details.some((d) => d.errorCode === "UNREGISTERED")) return "gone";
    if ((error?.status === "INVALID_ARGUMENT" || details.some((d) => d.errorCode === "INVALID_ARGUMENT"))
      && (details.some((d) => d.fieldViolations?.some((v) => v.field === "message.token"))
        || /registration token|\bFCM token\b/i.test(error?.message ?? ""))) return "gone";
    return "failed";
  } catch {
    return "failed";
  }
}
