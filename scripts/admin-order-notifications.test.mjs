import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import ts from "typescript";
import * as contract from "../app/lib/notify/contract.ts";

const adminId = "f71fa8af-3345-4863-b5c6-e9c0cc5bb227";
const otherId = "375e2b65-5c5f-4a79-815b-ccd54af76e24";
const orderId = "ORD-77ce049e-53ab-4069-ae09-608982ba225d";

function load(path, modules, env = {}, globals = {}) {
  const source = readFileSync(new URL(path, import.meta.url), "utf8");
  const result = ts.transpileModule(source, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
  });
  const exports = {};
  const required = { "server-only": {}, "./contract": contract, ...modules };
  runInNewContext(result.outputText, {
    exports,
    process: { env },
    console,
    URL,
    ...globals,
    require: (id) => {
      assert.ok(Object.hasOwn(required, id), `Unexpected dependency: ${id}`);
      return required[id];
    },
  });
  return exports;
}

test("only a currently verified, pinned shop admin receives an order notification", async () => {
  for (const scenario of [
    { id: undefined }, { id: "invalid-id" },
    { id: adminId, user: null },
    { id: adminId, user: { id: otherId, isAdmin: true } },
    { id: adminId, user: { id: adminId, isAdmin: false } },
    { id: adminId, user: { id: adminId, isAdmin: true }, sends: true },
  ]) {
    const lookups = [];
    const notices = [];
    const alerts = load("../app/lib/notify/admin-orders.ts", {
      "@/app/lib/supabase/auth-server": { isShopAdmin: (user) => user.isAdmin },
      "@/app/lib/supabase/admin": { supabaseAdmin: { auth: { admin: {
        getUserById: async (id) => {
          lookups.push(id);
          return { data: { user: scenario.user }, error: null };
        },
      } } } },
      "./index": { notifyUser: async (...args) => notices.push(args) },
    }, { CD_ADMIN_USER_ID: scenario.id });
    await alerts.notifyShopAdminOfOrder(orderId);
    assert.deepEqual(lookups, scenario.id === adminId ? [adminId] : []);
    assert.equal(notices.length, scenario.sends ? 1 : 0);
    if (scenario.sends) {
      const [recipient, notice, platform] = notices[0];
      assert.equal(recipient, adminId);
      assert.equal(platform, "android");
      assert.deepEqual(JSON.parse(JSON.stringify(notice)), {
        kind: "order", title: "New shop order", body: "A new order is ready to review in Admin.",
        url: "/admin?tab=orders", image_url: null, data: { order_id: orderId },
      });
      const push = contract.buildPushPayload(adminId, notice);
      const fcm = contract.buildFcmMessage("synthetic-token", push, "https://shop.example").message;
      assert.equal(fcm.android.notification.channel_id, "orders");
      assert.equal(fcm.data.tag, `order-${orderId}`);
      assert.equal(fcm.data.url, notice.url);
    }
  }
});

test("order code and test code deliver only to active Android devices of the admin", async () => {
  const sent = [];
  const inbox = [];
  const devices = [
    { id: "1", user_id: adminId, platform: "android", token: "admin-phone", disabled_at: null, promos: false },
    { id: "2", user_id: adminId, platform: "web", token: "admin-web", disabled_at: null },
    { id: "3", user_id: otherId, platform: "android", token: "buyer-phone", disabled_at: null },
    { id: "4", user_id: null, platform: "android", token: "guest-phone", disabled_at: null },
    { id: "5", user_id: adminId, platform: "android", token: "old-phone", disabled_at: "disabled" },
  ];
  const notify = load("../app/lib/notify/index.ts", {
    "node:crypto": { randomUUID: () => "mock-test-id" },
    "./fcm": { sendFcm: async (token, payload) => { sent.push({ token, payload }); return "sent"; } },
    "./web-push": { sendWebPush: async () => assert.fail("Web push must not be sent") },
    "@/app/lib/supabase/admin": { supabaseAdmin: { from(table) {
      if (table === "cd_notifications") return {
        insert: (record) => {
          inbox.push(record);
          return { select: () => ({ single: async () => ({ data: { id: "mock-inbox-id", user_id: record.user_id } }) }) };
        },
      };
      assert.equal(table, "cd_push_devices");
      let result = devices;
      const query = {
        select: () => query, order: () => query, limit: () => query,
        in: (field, values) => { result = result.filter((row) => values.includes(row[field])); return query; },
        eq: (field, value) => { result = result.filter((row) => row[field] === value); return query; },
        is: (field, value) => query.eq(field, value),
        returns: async () => ({ data: result }),
      };
      return query;
    } } },
  });
  const notice = { kind: "order", title: "New shop order", body: "New order in Admin.", url: "/admin?tab=orders", image_url: null };
  await notify.notifyUser(adminId, notice, "android");
  assert.deepEqual(sent.map((entry) => entry.token), ["admin-phone"]);
  assert.equal(inbox[0].user_id, adminId);
  assert.equal(sent[0].payload.id, "mock-inbox-id");

  const job = await notify.prepareTest(adminId, { ...notice, title: "Test alert" }, "android");
  assert.equal(job.device_count, 1);
  assert.equal((await job.send()).sent_count, 1);
  assert.deepEqual(sent.map((entry) => entry.token), ["admin-phone", "admin-phone"]);
  assert.equal(sent[1].payload.id, "mock-test-id");
  assert.equal(inbox.length, 1, "A test must not create an inbox item");
});

test("the test endpoint refuses non-admins and never enters the broadcast path", async () => {
  const tested = [];
  const notice = { kind: "order", title: "Test: new shop order" };
  const output = (body, status = 200) => ({ body, status });
  const modules = {
    "next/server": { after: () => assert.fail("Unexpected background callback"), NextResponse: { json: output } },
    "@/app/lib/notify": {
      broadcast: () => assert.fail("Must not broadcast"),
      prepareBroadcast: () => assert.fail("Must not prepare a broadcast"),
      prepareTest: async (...args) => {
        tested.push(args);
        return { device_count: 1, send: async () => ({ sent_count: 1, failed_count: 0 }) };
      },
    },
    "@/app/lib/notify/admin-orders": { adminOrderNotice: () => notice },
    "@/app/lib/notify/contract": contract,
    "@/app/lib/notify/http": {
      notificationBody: () => assert.fail("Test must not process custom payload"),
      notificationError: (status, message) => output({ error: message }, status),
      notificationUnavailable: (_, error) => { throw error; },
    },
    "@/app/lib/security/rate-limiter": { enforceRateLimits: async () => null },
    "@/app/lib/supabase/admin": {},
    "@/app/lib/supabase/auth-server": {
      requireSupabaseAdmin: async (req) => req.headers.get("authorization") === "Bearer mock-admin"
        ? { userId: adminId } : { response: output({ error: "Forbidden" }, 403) },
    },
  };
  const route = load("../app/api/admin/notifications/route.ts", modules, { FIREBASE_SERVICE_ACCOUNT: "synthetic-config" });
  const post = (mode, token) => new Request(`https://shop.example/api/admin/notifications?test=${mode}`, {
    method: "POST", headers: { authorization: `Bearer ${token}` },
  });

  assert.equal((await route.POST(post("admin-order", "not-admin"))).status, 403);
  assert.equal((await route.POST(post("unknown", "mock-admin"))).status, 400);
  assert.equal(tested.length, 0);
  assert.equal((await route.POST(post("admin-order", "mock-admin"))).body.sent_count, 1);
  assert.deepEqual(tested, [[adminId, notice, "android"]]);
});

test("quote handoff only queues an alert after verification, and caps alerts without blocking the handoff", async () => {
  const sent = [];
  const afters = [];
  const checked = [];
  const limits = [];
  const output = (body, { status = 200 } = {}) => ({ body, status });
  let capQuoteAlerts = false;
  const route = load("../app/api/custom-request/route.ts", {
    "node:crypto": { randomBytes: () => { throw new Error("Unexpected file write"); } },
    "next/server": { after: (fn) => afters.push(fn), NextResponse: { json: output } },
    "@/app/lib/supabase/customer-files": {},
    "@/app/lib/supabase/admin": {},
    "@/app/lib/security/request-body": { readBoundedBody: (req) => req.arrayBuffer() },
    "@/app/lib/security/rate-limiter": {
      getClientIp: () => "192.0.2.12",
      enforceRateLimits: async (...rules) => {
        limits.push(...rules);
        return capQuoteAlerts && rules.some(([scope]) => scope === "quote:alert-hourly")
          ? output({ error: "Limited" }, { status: 429 }) : null;
      },
    },
    "@/app/lib/security/turnstile": {
      verifyTurnstileToken: async (token, ip, action) => {
        checked.push({ token, ip, action });
        return { success: token === "verified-once" };
      },
    },
    "@/app/lib/notify/admin-orders": { notifyShopAdminOfQuoteStart: async () => sent.push("quote") },
  }, { NODE_ENV: "production", TURNSTILE_SECRET_KEY: "synthetic-config" }, { File, Response });
  const create = (intent, token, origin = "https://shop.example") => {
    const fd = new FormData();
    if (intent) fd.set("intent", intent);
    if (token) fd.set("turnstileToken", token);
    return new Request("https://shop.example/api/custom-request", {
      method: "POST", headers: { origin }, body: fd,
    });
  };
  assert.equal((await route.POST(create("", ""))).status, 200);
  assert.equal((await route.POST(create("whatsapp_handoff", "verified-once", "https://unrelated.example"))).status, 403);
  assert.equal((await route.POST(create("whatsapp_handoff", "bad"))).status, 403);
  assert.deepEqual(checked, [{ token: "bad", ip: "192.0.2.12", action: "custom_request" }]);
  assert.equal(afters.length, 0);

  assert.equal((await route.POST(create("whatsapp_handoff", "verified-once"))).status, 204);
  assert.equal(sent.length, 0);
  await afters.shift()();
  assert.deepEqual(sent, ["quote"]);
  assert.ok(limits.some(([scope, , cap]) => scope === "quote:alert-per-ip" && cap === 3));
  assert.ok(limits.some(([scope, , cap]) => scope === "quote:alert-hourly" && cap === 30));

  capQuoteAlerts = true;
  assert.equal((await route.POST(create("whatsapp_handoff", "verified-once"))).status, 204);
  await afters.shift()();
  assert.deepEqual(sent, ["quote"]);
});

test("quote notification is private, has no quote content and does not claim WhatsApp received it", async () => {
  const notices = [];
  const alerts = load("../app/lib/notify/admin-orders.ts", {
    "@/app/lib/supabase/auth-server": { isShopAdmin: () => true },
    "@/app/lib/supabase/admin": { supabaseAdmin: { auth: { admin: {
      getUserById: async () => ({ data: { user: { id: adminId } }, error: null }),
    } } } },
    "./index": { notifyUser: async (...args) => notices.push(args) },
  }, { CD_ADMIN_USER_ID: adminId });
  await alerts.notifyShopAdminOfQuoteStart();
  const [recipient, notice, platform] = notices[0];
  assert.equal(recipient, adminId);
  assert.equal(platform, "android");
  assert.equal(notice.title, "Custom quote started");
  assert.match(notice.body, /may not have sent/);
  assert.equal(notice.url, "/admin/analytics");
  assert.deepEqual(JSON.parse(JSON.stringify(notice.data)), { intent: "quote_start" });
});

test("a new review reaches only the pinned admin's Android app as an FCM push on the orders channel", async () => {
  const notices = [];
  const alerts = load("../app/lib/notify/admin-orders.ts", {
    "@/app/lib/supabase/auth-server": { isShopAdmin: (user) => user.isAdmin },
    "@/app/lib/supabase/admin": { supabaseAdmin: { auth: { admin: {
      getUserById: async () => ({ data: { user: { id: adminId, isAdmin: true } }, error: null }),
    } } } },
    "./index": { notifyUser: async (...args) => notices.push(args) },
  }, { CD_ADMIN_USER_ID: adminId });
  await alerts.notifyShopAdminOfReview(4);
  await alerts.notifyShopAdminOfReview(9);
  assert.equal(notices.length, 2);
  const [recipient, notice, platform] = notices[0];
  assert.equal(recipient, adminId);
  assert.equal(platform, "android");
  assert.equal(notice.title, "New review ★★★★☆");
  assert.equal(notices[1][1].title, "New review ★★★★★");
  assert.equal(notice.url, "/admin?tab=reviews");
  const fcm = contract.buildFcmMessage("synthetic-token", contract.buildPushPayload("inbox-id", notice), "https://shop.example").message;
  assert.equal(fcm.android.priority, "high");
  assert.equal(fcm.android.notification.channel_id, "orders");
  assert.ok(fcm.notification.title, "A notification payload lets Android show it with the app closed");
});
