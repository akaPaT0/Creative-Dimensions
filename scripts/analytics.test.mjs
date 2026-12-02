import test from "node:test";
import assert from "node:assert/strict";
import { classifyBot } from "../app/lib/analytics/bots.ts";
import { attribute, describeDevice, detectInApp } from "../app/lib/analytics/attribution.ts";

const IPHONE_SAFARI = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1";
const ANDROID_CHROME = "Mozilla/5.0 (Linux; Android 14; SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36";
const INSTAGRAM = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 345.0.0.0 (iPhone15,2; iOS 17_5; en_US; en; scale=3.00; 1179x2556; 634108168)";
const FACEBOOK = "Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/120.0 Mobile Safari/537.36 [FB_IAB/FB4A;FBAV/450.0.0.0;]";
const CUBOT = "Mozilla/5.0 (Linux; Android 10; CUBOT X30) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Mobile Safari/537.36";

test("AI, preview, search and SEO bots are classified", () => {
  const cases = [
    ["Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; GPTBot/1.2; +https://openai.com/gptbot", "GPTBot", "ai_training", "OpenAI"],
    ["Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; ChatGPT-User/1.0; +https://openai.com/bot", "ChatGPT-User", "ai_live", "OpenAI"],
    ["Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; OAI-SearchBot/1.0; +https://openai.com/searchbot", "OAI-SearchBot", "ai_search", "OpenAI"],
    ["Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; ClaudeBot/1.0; +claudebot@anthropic.com)", "ClaudeBot", "ai_training", "Anthropic"],
    ["Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; Claude-User/1.0; +Claude-User@anthropic.com)", "Claude-User", "ai_live", "Anthropic"],
    ["Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; PerplexityBot/1.0; +https://perplexity.ai/perplexitybot)", "PerplexityBot", "ai_search", "Perplexity"],
    ["Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; Perplexity-User/1.0; +https://perplexity.ai/perplexity-user)", "Perplexity-User", "ai_live", "Perplexity"],
    ["Mozilla/5.0 (Linux; Android 5.0) AppleWebKit/537.36 (KHTML, like Gecko) Mobile Safari/537.36 (compatible; Bytespider; spider-feedback@bytedance.com)", "Bytespider", "ai_training", "ByteDance"],
    ["CCBot/2.0 (https://commoncrawl.org/faq/)", "CCBot", "ai_training", "Common Crawl"],
    ["meta-externalagent/1.1 (+https://developers.facebook.com/docs/sharing/webmasters/crawler)", "meta-externalagent", "ai_training", "Meta"],
    ["facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)", "facebookexternalhit", "link_preview", "Meta"],
    ["facebookexternalhit/1.1 Facebot Twitterbot/1.0", "facebookexternalhit", "link_preview", "Meta"],
    ["WhatsApp/2.23.20.0 A", "WhatsApp", "link_preview", "Meta"],
    ["TelegramBot (like TwitterBot)", "TelegramBot", "link_preview", "Telegram"],
    ["Slackbot-LinkExpanding 1.0 (+https://api.slack.com/robots)", "Slackbot", "link_preview", "Slack"],
    ["Mozilla/5.0 (compatible; Discordbot/2.0; +https://discordapp.com)", "Discordbot", "link_preview", "Discord"],
    ["LinkedInBot/1.0 (compatible; Mozilla/5.0; Apache-HttpClient +http://www.linkedin.com)", "LinkedInBot", "link_preview", "LinkedIn"],
    ["Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)", "Googlebot", "search", "Google"],
    ["Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; bingbot/2.0; +http://www.bing.com/bingbot.htm) Chrome/116.0 Safari/537.36", "Bingbot", "search", "Microsoft"],
    ["Mozilla/5.0 (compatible; AhrefsBot/7.0; +http://ahrefs.com/robot/)", "AhrefsBot", "seo", "Ahrefs"],
    ["Mozilla/5.0 (compatible; SemrushBot/7~bl; +http://www.semrush.com/bot.html)", "SemrushBot", "seo", "Semrush"],
    ["python-requests/2.32.3", "python", "suspect", null],
    ["curl/8.5.0", "curl", "suspect", null],
    ["Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/131.0.0.0 Safari/537.36", "headless", "suspect", null],
    ["SomeNewCrawler/1.0 (+https://example.com/bot)", "unknown-bot", "other_bot", null],
  ];
  for (const [ua, name, kind, operator] of cases) {
    assert.deepEqual(classifyBot(ua), { name, kind, operator }, ua);
  }
  assert.equal(classifyBot("")?.kind, "suspect");
});

test("people, including in-app browsers, are not bots", () => {
  for (const ua of [IPHONE_SAFARI, ANDROID_CHROME, INSTAGRAM, FACEBOOK, CUBOT]) {
    assert.equal(classifyBot(ua), null, ua);
  }
});

test("in-app browsers are detected", () => {
  assert.equal(detectInApp(INSTAGRAM), "instagram");
  assert.equal(detectInApp(FACEBOOK), "facebook");
  assert.equal(detectInApp(IPHONE_SAFARI), null);
  assert.equal(detectInApp("WhatsApp/2.23.20.0 A"), null);
});

const at = (url, referrer = "", userAgent = IPHONE_SAFARI) =>
  attribute({ url, referrer, userAgent, ownHost: "www.creativedimensionslb.com" });

test("AI assistants are recognised from tags and referrers", () => {
  assert.deepEqual(
    [at("https://www.creativedimensionslb.com/shop?utm_source=chatgpt.com").source, at("https://www.creativedimensionslb.com/shop?utm_source=chatgpt.com").ai_source],
    ["ai", "chatgpt"]
  );
  assert.equal(at("https://www.creativedimensionslb.com/", "https://www.perplexity.ai/search/abc").ai_source, "perplexity");
  assert.equal(at("https://www.creativedimensionslb.com/", "https://claude.ai/").ai_source, "claude");
  assert.equal(at("https://www.creativedimensionslb.com/", "https://gemini.google.com/").ai_source, "gemini");
  assert.equal(at("https://www.creativedimensionslb.com/", "https://copilot.microsoft.com/").ai_source, "copilot");
  assert.equal(at("https://www.creativedimensionslb.com/", "https://www.bing.com/chat?q=x").ai_source, "copilot");
  assert.equal(at("https://www.creativedimensionslb.com/", "https://chat.openai.com/").ai_source, "chatgpt");
});

test("shares, social, search and direct visits", () => {
  const shared = at("https://www.creativedimensionslb.com/shop/keychains/x?s=ab12cd34", "", INSTAGRAM);
  assert.deepEqual([shared.source, shared.medium, shared.share_code, shared.in_app], ["shared_link", "share", "ab12cd34", "instagram"]);
  assert.equal(at("https://www.creativedimensionslb.com/", "", INSTAGRAM).source, "instagram");
  assert.equal(at("https://www.creativedimensionslb.com/", "https://l.instagram.com/").source, "instagram");
  assert.equal(at("https://www.creativedimensionslb.com/", "https://www.google.com/").source, "google");
  assert.equal(at("https://www.creativedimensionslb.com/", "https://www.bing.com/search?q=x").source, "bing");
  assert.equal(at("https://www.creativedimensionslb.com/", "https://www.creativedimensionslb.com/shop").source, "direct");
  assert.equal(at("https://www.creativedimensionslb.com/", "https://creativedimensionslb.com/shop").source, "direct");
  assert.equal(at("https://www.creativedimensionslb.com/?utm_source=ig&utm_medium=social").source, "instagram");
  assert.equal(at("https://www.creativedimensionslb.com/?utm_source=newsletter").source, "email");
  assert.equal(at("https://www.creativedimensionslb.com/", "https://www.google.com/search?q=secret").referrer, "https://www.google.com/search");
  assert.equal(at("https://www.creativedimensionslb.com/?s=BAD").share_code, null);
});

test("devices are described", () => {
  assert.deepEqual(describeDevice(IPHONE_SAFARI), { device: "mobile", os: "iOS", browser: "Safari" });
  assert.deepEqual(describeDevice(ANDROID_CHROME), { device: "mobile", os: "Android", browser: "Chrome" });
  assert.deepEqual(describeDevice(INSTAGRAM), { device: "mobile", os: "iOS", browser: "instagram" });
  assert.equal(describeDevice("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15", 5).device, "tablet");
  assert.equal(describeDevice("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0").browser, "Edge");
});
