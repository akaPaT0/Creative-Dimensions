/**
 * Where a visit came from and what it is running on. Pure functions so the
 * browser tracker, the Android app contract and tests share one definition.
 */

export type Source =
  | "instagram"
  | "whatsapp"
  | "facebook"
  | "tiktok"
  | "google"
  | "bing"
  | "ai"
  | "shared_link"
  | "email"
  | "direct"
  | "other";

export type AiSource = "chatgpt" | "perplexity" | "claude" | "gemini" | "copilot" | "other_ai";
export type InApp = "instagram" | "facebook" | "tiktok" | "whatsapp" | "snapchat";

export type Attribution = {
  source: Source;
  medium: string;
  ai_source: AiSource | null;
  referrer: string | null;
  landing_path: string;
  utm_source: string | null;
  utm_medium: string | null;
  utm_campaign: string | null;
  share_code: string | null;
  in_app: InApp | null;
};

export const SHARE_CODE = /^[a-z0-9]{8}$/;

/** In-app browsers announce themselves in the User-Agent. */
export function detectInApp(ua: string): InApp | null {
  if (/Instagram/i.test(ua)) return "instagram";
  if (/FBAN|FBAV|FB_IAB|FBIOS|\[FB/i.test(ua)) return "facebook";
  if (/musical_ly|BytedanceWebview|TikTok|trill_/i.test(ua)) return "tiktok";
  if (/Snapchat/i.test(ua)) return "snapchat";
  // The WhatsApp preview crawler starts with "WhatsApp/"; the in-app browser only contains it.
  if (/.WhatsApp/i.test(ua)) return "whatsapp";
  return null;
}

function aiFromText(value: string): AiSource | null {
  const v = value.toLowerCase();
  if (/chatgpt|openai|^gpt/.test(v)) return "chatgpt";
  if (/perplexity/.test(v)) return "perplexity";
  if (/claude|anthropic/.test(v)) return "claude";
  if (/gemini|bard/.test(v)) return "gemini";
  if (/copilot/.test(v)) return "copilot";
  if (/deepseek|mistral|le-?chat|meta[._ -]?ai|grok|you\.com|phind|poe\.com|kagi|qwen|kimi|moonshot|doubao|manus|duckassist|huggingchat|character\.ai|chatbot|llm|^ai$|^ai[-_ .]|[-_ .]ai$/.test(v)) return "other_ai";
  return null;
}

function aiFromReferrer(host: string, path: string): AiSource | null {
  if (host === "chatgpt.com" || host.endsWith(".chatgpt.com") || host === "chat.openai.com") return "chatgpt";
  if (host === "perplexity.ai" || host.endsWith(".perplexity.ai")) return "perplexity";
  if (host === "claude.ai" || host.endsWith(".claude.ai")) return "claude";
  if (host === "gemini.google.com" || host === "bard.google.com") return "gemini";
  if (host === "copilot.microsoft.com" || (/(^|\.)bing\.com$/.test(host) && path.startsWith("/chat"))) return "copilot";
  if (
    ["chat.deepseek.com", "chat.mistral.ai", "meta.ai", "www.meta.ai", "grok.com", "you.com", "www.phind.com", "poe.com", "kagi.com"].includes(host)
  ) {
    return "other_ai";
  }
  return null;
}

function sourceFromName(value: string): Exclude<Source, "ai" | "shared_link" | "direct"> | null {
  const v = value.toLowerCase();
  if (/^(ig|instagram)/.test(v) || v.includes("instagram")) return "instagram";
  if (/^(wa|whatsapp)/.test(v) || v.includes("whatsapp")) return "whatsapp";
  if (/^(fb|facebook|meta)/.test(v) || v.includes("facebook")) return "facebook";
  if (v.includes("tiktok")) return "tiktok";
  if (v.includes("google")) return "google";
  if (v.includes("bing")) return "bing";
  if (/e-?mail|newsletter|gmail|outlook/.test(v)) return "email";
  return null;
}

function referrerSource(host: string): { source: Source; medium: string } | null {
  if (/(^|\.)instagram\.com$/.test(host)) return { source: "instagram", medium: "social" };
  if (/(^|\.)(facebook\.com|fb\.com|fb\.me|messenger\.com)$/.test(host)) return { source: "facebook", medium: "social" };
  if (/(^|\.)(whatsapp\.com|whatsapp\.net|wa\.me)$/.test(host)) return { source: "whatsapp", medium: "social" };
  if (/(^|\.)tiktok\.com$/.test(host)) return { source: "tiktok", medium: "social" };
  if (/^(mail\.google\.com|outlook\.live\.com|outlook\.office\.com|mail\.yahoo\.com)$/.test(host)) return { source: "email", medium: "email" };
  if (/(^|\.)google\.[a-z.]+$/.test(host) || host === "com.google.android.googlequicksearchbox") return { source: "google", medium: "search" };
  if (/(^|\.)bing\.com$/.test(host)) return { source: "bing", medium: "search" };
  if (/(^|\.)(duckduckgo\.com|search\.yahoo\.com|yandex\.[a-z]+|ecosia\.org|search\.brave\.com|baidu\.com)$/.test(host)) {
    return { source: "other", medium: "search" };
  }
  if (/(^|\.)(t\.co|x\.com|twitter\.com|linkedin\.com|lnkd\.in|pinterest\.[a-z.]+|reddit\.com|snapchat\.com|youtube\.com|t\.me|telegram\.org)$/.test(host)) {
    return { source: "other", medium: "social" };
  }
  return null;
}

function clean(value: string | null, max = 100) {
  const v = (value ?? "").replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, max);
  return v || null;
}

/**
 * Attribute the first page of a session. `referrer` is ignored when it is our
 * own site. Android app/webview referrers (android-app://...) are kept as hosts.
 */
export function attribute(input: { url: string; referrer: string; userAgent: string; ownHost: string }): Attribution {
  const url = new URL(input.url);
  const params = url.searchParams;
  // Some links carry a plain ?source= or ?ref= instead of utm_source.
  const utm_source = clean(params.get("utm_source") ?? params.get("source") ?? params.get("ref"));
  const utm_medium = clean(params.get("utm_medium"));
  const utm_campaign = clean(params.get("utm_campaign"));
  const shareParam = (params.get("s") ?? "").trim().toLowerCase();
  const share_code = SHARE_CODE.test(shareParam) ? shareParam : null;
  const in_app = detectInApp(input.userAgent);

  let refHost = "";
  let refPath = "";
  let referrer: string | null = null;
  try {
    if (input.referrer) {
      const ref = new URL(input.referrer);
      const ownBase = input.ownHost.replace(/^www\./, "");
      const host = ref.hostname.toLowerCase();
      if (host.replace(/^www\./, "") !== ownBase) {
        refHost = host;
        refPath = ref.pathname;
        // Origin and path only: never another site's query string (search terms, tokens).
        referrer = clean(ref.protocol === "android-app:" ? `android-app://${host}` : `${ref.origin}${ref.pathname}`, 300);
      }
    }
  } catch {
    referrer = null;
  }

  const base = { referrer, landing_path: url.pathname.slice(0, 300), utm_source, utm_medium, utm_campaign, share_code, in_app };
  const paid = /cpc|ppc|paid|ads?$/i.test(utm_medium ?? "");

  // 1. Our own share links.
  if (share_code) return { ...base, source: "shared_link", medium: "share", ai_source: null };

  // 2. Campaign tags (ChatGPT adds utm_source=chatgpt.com to links it shows).
  if (utm_source) {
    const ai = aiFromText(utm_source);
    if (ai) return { ...base, source: "ai", medium: "ai", ai_source: ai };
    const named = sourceFromName(utm_source);
    const medium = paid ? "paid" : utm_medium?.toLowerCase() || (named === "google" || named === "bing" ? "search" : named === "email" ? "email" : "social");
    return { ...base, source: named ?? "other", medium: named ? medium : utm_medium?.toLowerCase() || "referral", ai_source: null };
  }

  // 3. The page that linked here.
  if (refHost) {
    const ai = aiFromReferrer(refHost, refPath);
    if (ai) return { ...base, source: "ai", medium: "ai", ai_source: ai };
    if (refHost === "com.google.android.gm") return { ...base, source: "email", medium: "email", ai_source: null };
    if (refHost === "com.instagram.android") return { ...base, source: "instagram", medium: "social", ai_source: null };
    if (refHost === "com.facebook.katana") return { ...base, source: "facebook", medium: "social", ai_source: null };
    const known = referrerSource(refHost);
    if (known) return { ...base, ...known, ai_source: null };
    return { ...base, source: "other", medium: "referral", ai_source: null };
  }

  // 4. Opened inside a social app's browser without a referrer.
  if (in_app && in_app !== "snapchat") return { ...base, source: in_app, medium: "social", ai_source: null };
  if (in_app === "snapchat") return { ...base, source: "other", medium: "social", ai_source: null };

  return { ...base, source: "direct", medium: "direct", ai_source: null };
}

export type DeviceInfo = { device: "mobile" | "tablet" | "desktop"; os: string; browser: string };

export function describeDevice(ua: string, maxTouchPoints = 0): DeviceInfo {
  const iPadOS = /Macintosh/.test(ua) && maxTouchPoints > 1;
  const device = /iPad|Tablet|PlayBook|Silk/i.test(ua) || iPadOS || (/Android/i.test(ua) && !/Mobile/i.test(ua))
    ? "tablet"
    : /Mobi|iPhone|iPod|Android|Windows Phone/i.test(ua)
      ? "mobile"
      : "desktop";
  const os = /iPhone|iPad|iPod/.test(ua) || iPadOS
    ? "iOS"
    : /Android/i.test(ua)
      ? "Android"
      : /Windows/i.test(ua)
        ? "Windows"
        : /CrOS/.test(ua)
          ? "ChromeOS"
          : /Mac OS X|Macintosh/.test(ua)
            ? "macOS"
            : /Linux/i.test(ua)
              ? "Linux"
              : "other";
  const inApp = detectInApp(ua);
  const browser = inApp
    ? inApp
    : /Edg(e|A|iOS)?\//.test(ua)
      ? "Edge"
      : /OPR\/|Opera/.test(ua)
        ? "Opera"
        : /SamsungBrowser/.test(ua)
          ? "Samsung Internet"
          : /Firefox|FxiOS/.test(ua)
            ? "Firefox"
            : /Chrome|CriOS/.test(ua)
              ? "Chrome"
              : /Safari/.test(ua)
                ? "Safari"
                : "other";
  return { device, os, browser };
}
