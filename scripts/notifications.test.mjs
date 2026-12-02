import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { runInNewContext } from "node:vm";
import {
  buildFcmMessage, buildPushPayload, parseAnnouncement, parseDevice, parseDeviceMutation,
  parseInboxQuery, parseReadRequest, shortenNotificationText, sitePath,
} from "../app/lib/notify/contract.ts";

const id = "52eb2309-fb23-4534-9a8d-172020b90ec4";
const order = {
  kind: "order", title: "Your order status changed", body: "Order CD101 is shipped.",
  url: "/orders/101", image_url: null, data: { order_id: "101", status: "shipped" },
};
const announcement = {
  kind: "promo", title: "Weekend sale", body: "Browse the shop.", url: "/shop?source=push",
  image_url: "/icon.png", audience: { platform: "all", liked_product_id: "CH001" },
};

test("web and Android share the inbox ID, destination and grouping tag", () => {
  const push = buildPushPayload(id, order);
  assert.deepEqual(push, {
    id, kind: "order", title: order.title, body: order.body, url: order.url, image: null, tag: "order-101",
  });
  assert.deepEqual(buildFcmMessage("android-token", push, "https://shop.example"), {
    message: {
      token: "android-token",
      notification: { title: push.title, body: push.body },
      data: { id, kind: "order", url: "/orders/101", tag: "order-101" },
      android: { priority: "high", notification: {
        channel_id: "orders", tag: "order-101", click_action: "OPEN_CD_NOTIFICATION",
      } },
    },
  });
});

test("FCM routes product and promo payloads to the contract channels", () => {
  const product = buildPushPayload(id, { ...order, kind: "price_drop", url: null, data: { product_id: "CH001" } });
  assert.equal(product.url, "/shop");
  assert.equal(product.tag, "price_drop-CH001");
  assert.equal(buildFcmMessage("token", product, "https://shop.example").message.android.notification.channel_id, "account");
  const promo = buildFcmMessage("token", buildPushPayload(id, announcement), "https://shop.example").message;
  assert.equal(promo.android.notification.channel_id, "promos");
  assert.equal(promo.notification.image, "https://shop.example/icon.png");
  assert.equal(promo.android.notification.tag, `promo-${id}`);
});

test("announcement validation accepts contract limits and only local destinations", () => {
  assert.deepEqual(parseAnnouncement(announcement), announcement);
  assert.equal(parseAnnouncement({ ...announcement, body: "First line\r\nSecond line" }).body, "First line\nSecond line");
  assert.ok(parseAnnouncement({ ...announcement, title: "🎉".repeat(80), body: "x".repeat(240) }));
  assert.equal(shortenNotificationText("🎉".repeat(81), 80), "🎉".repeat(80));
  for (const url of ["//other.example", "/\\other.example", "/example/..//other.example", "javascript:alert(1)", "https://shop.example/shop"]) {
    assert.equal(sitePath(url), null);
    assert.equal(parseAnnouncement({ ...announcement, url }), null);
  }
  for (const change of [
    { kind: "order" }, { title: "a".repeat(81) }, { body: "a".repeat(241) },
    { audience: { platform: "android" } }, { audience: { platform: "all", liked_product_id: ["CH001"] } },
    { image_url: "http://shop.example/img.png" }, { image_url: "https://user:secret@shop.example/img.png" },
  ]) assert.equal(parseAnnouncement({ ...announcement, ...change }), null);
});

test("device validation keeps Android and encrypted web credentials distinct", () => {
  const token = "https://fcm.googleapis.com/fcm/send/example";
  const keys = { p256dh: "A".repeat(87), auth: "a".repeat(22) };
  assert.deepEqual(parseDevice({ platform: "web", token, keys, promos: false }), {
    platform: "web", token, keys, promos: false, app_version: null,
  });
  const android = { platform: "android", token: "android:synthetic_registration_token-100", app_version: "2.0.0" };
  assert.deepEqual(parseDevice(android), { ...android, keys: null, promos: null });
  assert.equal(parseDevice({ ...android, keys }), null);
  assert.equal(parseDevice({ ...android, promos: "true" }), null);
  assert.equal(parseDevice({ platform: "web", token, keys: { ...keys, auth: "short" } }), null);
  for (const endpoint of ["http://fcm.googleapis.com/fcm/send/example", "https://127.0.0.1/path",
    "https://[::1]/path", "https://localhost/path", "https://example.com:8443/path", "https:example.com/path",
    "https://fcm.googleapis.com/fcm/send/example#fragment"]) {
    assert.equal(parseDevice({ platform: "web", token: endpoint, keys }), null);
  }
  assert.deepEqual(parseDeviceMutation({ token, promos: false }, true), { token, promos: false });
  assert.equal(parseDeviceMutation({ token }, true), null);
});

test("inbox read and paging validate UUIDs, page size and preserve cursor precision", () => {
  assert.deepEqual(parseReadRequest({ all: true }), { all: true });
  assert.deepEqual(parseReadRequest({ ids: [id, id] }), { ids: [id] });
  for (const input of [{ all: true, ids: [id] }, { ids: [] }, { ids: ["random"] }, { ids: Array(101).fill(id) }]) {
    assert.equal(parseReadRequest(input), null);
  }
  const before = "2026-12-02T10:00:00.123456+00:00";
  assert.deepEqual(parseInboxQuery(new URLSearchParams({ before, limit: "30" })), { before, limit: 30 });
  assert.deepEqual(parseInboxQuery(new URLSearchParams()), { before: null, limit: 30 });
  for (const input of [{ before: "yesterday" }, { limit: "0" }, { limit: "101" }, { limit: "1.2" }]) {
    assert.equal(parseInboxQuery(new URLSearchParams(input)), null);
  }
});

test("service worker shows push content and sends clicks only to the shop", async () => {
  const handlers = {};
  const shown = [];
  const opened = [];
  const navigated = [];
  const current = {
    url: "https://shop.example/shop?category=keychains",
    navigate: async (url) => { navigated.push(url); return current; },
    focus: async () => {},
  };
  runInNewContext(await readFile(new URL("../public/sw.js", import.meta.url), "utf8"), {
    URL, self: {
      location: { origin: "https://shop.example" },
      addEventListener: (name, listener) => { handlers[name] = listener; },
      registration: { showNotification: async (...args) => { shown.push(args); } },
    },
    clients: { matchAll: async () => [current], openWindow: async (url) => { opened.push(url); } },
  });
  const payload = buildPushPayload(id, announcement);
  await new Promise((resolve) => handlers.push({ data: { json: () => payload }, waitUntil: (promise) => resolve(promise) }));
  assert.equal(shown[0][0], payload.title);
  assert.equal(shown[0][1].icon, "/icon.png");
  assert.equal(shown[0][1].data.url, payload.url);
  const click = (url) => new Promise((resolve) => handlers.notificationclick({
    notification: { close() {}, data: { id, url } }, waitUntil: (promise) => resolve(promise),
  }));
  await click("/shop?source=push#products");
  assert.equal(navigated[0], `https://shop.example/shop?source=push&n=${id}#products`);
  await click("/orders/101");
  assert.equal(opened[0], `https://shop.example/orders/101?n=${id}`);
  await click("//unsafe.example");
  assert.equal(navigated[1], `https://shop.example/shop?n=${id}`);
});
