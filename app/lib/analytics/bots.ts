/**
 * Known automated visitors, matched against the User-Agent. Checked in order:
 * specific names first, then generic tokens. Used by proxy.ts to log bot hits
 * and by the browser tracker and /api/a to keep bots out of human analytics.
 *
 * Keep this list current: add new AI crawlers and fetchers as operators
 * publish them (each entry links the operator's bot documentation by name).
 */

export type BotKind =
  | "ai_training" // collects pages to train models
  | "ai_live" // fetches a page because a person asked an AI assistant right now
  | "ai_search" // indexes pages for an AI search/answer product
  | "link_preview" // builds the preview card when a link is pasted into a chat or post
  | "search" // classic search engine crawler
  | "seo" // SEO / backlink tools
  | "other_bot" // monitoring, generic crawlers
  | "suspect"; // scripts and headless browsers pretending less

export type BotMatch = { name: string; kind: BotKind; operator: string | null };

type Rule = readonly [pattern: RegExp, name: string, kind: BotKind, operator: string | null];

const RULES: readonly Rule[] = [
  // AI assistants fetching a page for a user right now.
  [/ChatGPT-User/i, "ChatGPT-User", "ai_live", "OpenAI"],
  [/ChatGPT-Agent|Operator\/[\d.]+.*openai/i, "ChatGPT-Agent", "ai_live", "OpenAI"],
  [/Claude-User/i, "Claude-User", "ai_live", "Anthropic"],
  [/Perplexity-User/i, "Perplexity-User", "ai_live", "Perplexity"],
  [/MistralAI-User/i, "MistralAI-User", "ai_live", "Mistral"],
  [/meta-externalfetcher/i, "meta-externalfetcher", "ai_live", "Meta"],
  [/Gemini-Deep-Research/i, "Gemini-Deep-Research", "ai_live", "Google"],
  [/Google-CloudVertexBot/i, "Google-CloudVertexBot", "ai_live", "Google"],
  [/DuckAssistBot/i, "DuckAssistBot", "ai_live", "DuckDuckGo"],
  [/Manus-User|ManusBot/i, "Manus-User", "ai_live", "Manus"],

  // AI search / answer engines.
  [/OAI-SearchBot/i, "OAI-SearchBot", "ai_search", "OpenAI"],
  [/Claude-SearchBot/i, "Claude-SearchBot", "ai_search", "Anthropic"],
  [/PerplexityBot/i, "PerplexityBot", "ai_search", "Perplexity"],
  [/YouBot/i, "YouBot", "ai_search", "You.com"],
  [/PhindBot/i, "PhindBot", "ai_search", "Phind"],
  [/ExaBot/i, "ExaBot", "ai_search", "Exa"],
  [/Andibot/i, "Andibot", "ai_search", "Andi"],

  // AI model training crawlers.
  [/GPTBot/i, "GPTBot", "ai_training", "OpenAI"],
  [/ClaudeBot|anthropic-ai|Claude-Web/i, "ClaudeBot", "ai_training", "Anthropic"],
  [/Google-Extended/i, "Google-Extended", "ai_training", "Google"],
  [/Applebot-Extended/i, "Applebot-Extended", "ai_training", "Apple"],
  [/CCBot/i, "CCBot", "ai_training", "Common Crawl"],
  [/Bytespider|TikTokSpider/i, "Bytespider", "ai_training", "ByteDance"],
  [/meta-externalagent/i, "meta-externalagent", "ai_training", "Meta"],
  [/FacebookBot/i, "FacebookBot", "ai_training", "Meta"],
  [/Amazonbot/i, "Amazonbot", "ai_training", "Amazon"],
  [/cohere-ai|cohere-training-data-crawler/i, "cohere-ai", "ai_training", "Cohere"],
  [/AI2Bot/i, "AI2Bot", "ai_training", "Allen Institute"],
  [/Diffbot/i, "Diffbot", "ai_training", "Diffbot"],
  [/Timpibot/i, "Timpibot", "ai_training", "Timpi"],
  [/ImagesiftBot/i, "ImagesiftBot", "ai_training", "ImageSift"],
  [/omgili|Webzio/i, "Webzio", "ai_training", "Webz.io"],
  [/PanguBot/i, "PanguBot", "ai_training", "Huawei"],
  [/Kangaroo Bot/i, "Kangaroo Bot", "ai_training", "Kangaroo LLM"],
  [/img2dataset/i, "img2dataset", "ai_training", null],
  [/DeepSeekBot/i, "DeepSeekBot", "ai_training", "DeepSeek"],
  [/xAI-Bot|GrokBot/i, "xAI-Bot", "ai_training", "xAI"],

  // Link previews in chats and social posts. Checked before search engines
  // because Apple's iMessage preview also says "Twitterbot"; Telegram says
  // "like TwitterBot", so it comes before Twitterbot.
  [/facebookexternalhit|Facebot/i, "facebookexternalhit", "link_preview", "Meta"],
  [/^WhatsApp\//i, "WhatsApp", "link_preview", "Meta"],
  [/TelegramBot/i, "TelegramBot", "link_preview", "Telegram"],
  [/Twitterbot/i, "Twitterbot", "link_preview", "X"],
  [/Slackbot|Slack-ImgProxy/i, "Slackbot", "link_preview", "Slack"],
  [/Discordbot/i, "Discordbot", "link_preview", "Discord"],
  [/LinkedInBot/i, "LinkedInBot", "link_preview", "LinkedIn"],
  [/Pinterestbot|Pinterest\/0\./i, "Pinterestbot", "link_preview", "Pinterest"],
  [/SkypeUriPreview/i, "SkypeUriPreview", "link_preview", "Microsoft"],
  [/Snap URL Preview/i, "Snapchat", "link_preview", "Snap"],
  [/redditbot/i, "redditbot", "link_preview", "Reddit"],
  [/Embedly/i, "Embedly", "link_preview", "Embedly"],
  [/Iframely/i, "Iframely", "link_preview", "Iframely"],
  [/Google-PageRenderer|GoogleDocs/i, "Google-PageRenderer", "link_preview", "Google"],
  [/Mastodon\//i, "Mastodon", "link_preview", null],
  [/Bluesky Cardyb/i, "Bluesky", "link_preview", "Bluesky"],

  // Search engines.
  [/Googlebot|Google-InspectionTool|Storebot-Google|AdsBot-Google|Mediapartners-Google|APIs-Google|GoogleOther|Google-Safety/i, "Googlebot", "search", "Google"],
  [/bingbot|BingPreview|msnbot|adidxbot/i, "Bingbot", "search", "Microsoft"],
  [/Applebot/i, "Applebot", "search", "Apple"],
  [/DuckDuckBot|DuckDuckGo-Favicons-Bot/i, "DuckDuckBot", "search", "DuckDuckGo"],
  [/YandexBot|YandexImages|YandexMobileBot|YandexRenderResourcesBot/i, "YandexBot", "search", "Yandex"],
  [/Baiduspider/i, "Baiduspider", "search", "Baidu"],
  [/Slurp/i, "Yahoo Slurp", "search", "Yahoo"],
  [/PetalBot|AspiegelBot/i, "PetalBot", "search", "Huawei"],
  [/SeznamBot/i, "SeznamBot", "search", "Seznam"],
  [/Sogou/i, "Sogou", "search", "Sogou"],
  [/Yeti\//i, "Naver Yeti", "search", "Naver"],
  [/Qwantbot|Qwant/i, "Qwantbot", "search", "Qwant"],
  [/Mojeekbot/i, "Mojeekbot", "search", "Mojeek"],
  [/Brave(?:Search)?Bot/i, "BraveBot", "search", "Brave"],

  // SEO and backlink tools.
  [/AhrefsBot|AhrefsSiteAudit/i, "AhrefsBot", "seo", "Ahrefs"],
  [/SemrushBot|SiteAuditBot|SplitSignalBot/i, "SemrushBot", "seo", "Semrush"],
  [/MJ12bot/i, "MJ12bot", "seo", "Majestic"],
  [/DotBot|rogerbot/i, "DotBot", "seo", "Moz"],
  [/Screaming Frog/i, "Screaming Frog", "seo", "Screaming Frog"],
  [/serpstatbot/i, "serpstatbot", "seo", "Serpstat"],
  [/BLEXBot/i, "BLEXBot", "seo", "WebMeUp"],
  [/DataForSeoBot/i, "DataForSeoBot", "seo", "DataForSEO"],
  [/Barkrowler/i, "Barkrowler", "seo", "Babbar"],
  [/SEOkicks|seoscanners|Seekport/i, "seo-crawler", "seo", null],

  // Monitoring and platform fetchers.
  [/UptimeRobot/i, "UptimeRobot", "other_bot", "UptimeRobot"],
  [/Pingdom/i, "Pingdom", "other_bot", "Pingdom"],
  [/vercel-(?:screenshot|favicon)|vercelbot/i, "Vercel", "other_bot", "Vercel"],
  [/Chrome-Lighthouse|PageSpeed/i, "Lighthouse", "other_bot", "Google"],

  // Headless browsers and scripts.
  [/HeadlessChrome|PhantomJS|Puppeteer|Playwright|Selenium|Electron\/[\d.]+ .*Headless/i, "headless", "suspect", null],
  [/python-requests|python-urllib|aiohttp|httpx|Scrapy/i, "python", "suspect", null],
  [/^curl\//i, "curl", "suspect", null],
  [/^Wget/i, "wget", "suspect", null],
  [/Go-http-client|^Java\/|Apache-HttpClient|okhttp|axios\/|node-fetch|undici|libwww-perl|PostmanRuntime|insomnia|^got |HttpClient/i, "http-client", "suspect", null],

  // Anything else that calls itself a bot.
  // "\bbot\b" (not plain "bot") so phone names like CUBOT stay human.
  [/\bbot\b|bot\/\d|crawl|spider|scraper|fetcher|link ?preview|archiver|\+https?:\/\/|^Mozilla\/5\.0 \(compatible\)$/i, "unknown-bot", "other_bot", null],
];

/** Classify a User-Agent. Returns null for ordinary browsers (and in-app browsers). */
export function classifyBot(userAgent: string | null | undefined): BotMatch | null {
  const ua = (userAgent ?? "").trim();
  if (!ua) return { name: "empty-ua", kind: "suspect", operator: null };
  for (const [pattern, name, kind, operator] of RULES) {
    if (pattern.test(ua)) return { name, kind, operator };
  }
  return null;
}
