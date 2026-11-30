import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { createServer } from "node:http";
import { once } from "node:events";
import sharp from "sharp";

// Real Next.js HTTP handlers and image codec. Supabase HTTP is a disposable fixture.
// Database locking and RLS are exercised separately in security-postgres.sh.
const shopUser = { id: randomUUID(), email: "shop@example.invalid", email_confirmed_at: new Date().toISOString() };
const siteAdmin = { id: randomUUID(), email: "admin@example.invalid", email_confirmed_at: new Date().toISOString() };
const orders = new Map();
const files = new Map();
const signedLinks = new Map();
const counts = new Map();
const fallbackImage = "/catalog-fixture.png";
let clock = 0;
const address = { id: randomUUID(), full_name: "Fixture", phone: "12345678", line1: "Test", city: "Test", is_default: true };
const fixture = createServer(async (request, response) => {
  try {
    const url = new URL(request.url, "http://localhost");
    const auth = request.headers.authorization?.split(" ")[1];
    const json = (value, status = 200) => {
      response.writeHead(status, { "Content-Type": "application/json" });
      response.end(JSON.stringify(value));
    };
    const body = async () => {
      const chunks = [];
      for await (const chunk of request) chunks.push(chunk);
      return Buffer.concat(chunks);
    };
    const read = async () => JSON.parse(await body());
    if (url.pathname === "/auth/v1/user") {
      if (auth === "shop-fixture") return json(shopUser);
      if (auth === "admin-fixture") return json(siteAdmin);
      return json({ message: "Invalid fixture token" }, 401);
    }
    if (url.pathname.endsWith("/rpc/cd_consume_rate_limit")) {
      const args = await read();
      const key = args.p_scope + args.p_subject;
      const count = counts.get(key) || 0;
      if (count >= args.p_limit) return json(args.p_seconds);
      counts.set(key, count + 1);
      return json(0);
    }
    if (url.pathname.endsWith("/rpc/cd_place_order")) {
      const args = await read();
      const key = args.p_user_id + args.p_key;
      const previous = orders.get(key);
      if (previous) return json({
        status: previous.cd_request_digest === args.p_digest ? "replay" : "conflict", order: previous,
      });
      const order = { ...args.p_order, cd_request_digest: args.p_digest,
        order_number: "CD-FIXTURE", invoice: { ...args.p_order.invoice, invoiceNumber: "INV-FIXTURE" } };
      orders.set(key, order);
      return json({ status: "created", order });
    }
    if (url.pathname.endsWith("/rest/v1/orders")) {
      const user = url.searchParams.get("user_id")?.slice(3);
      const key = url.searchParams.get("cd_idempotency_key")?.slice(3);
      if (key) return json(orders.get(user + key) ?? null);
      return json([...orders.values()].filter((order) => order.user_id === user));
    }
    if (url.pathname.endsWith("/rest/v1/user_addresses")) return json([address]);
    if (url.pathname.endsWith("/rest/v1/products")) {
      return json([{ SKU: "FIXTURE", Name: "Fixture product", slug: "fixture", category: "keychains", image: fallbackImage, priceUSD: 12 }]);
    }
    if (url.pathname.endsWith("/rest/v1/cd_promo_codes")) return json(null);
    const privateUpload = "/storage/v1/object/cd-customer-files/";
    const avatarUpload = "/storage/v1/object/product_images/avatars/";
    if (request.method === "POST" && (url.pathname.startsWith(privateUpload) || url.pathname.startsWith(avatarUpload))) {
      files.set(url.pathname, await body());
      return json({ Key: url.pathname });
    }
    const signer = "/storage/v1/object/sign/cd-customer-files/";
    if (url.pathname.startsWith(signer) && request.method === "POST") {
      const path = privateUpload + url.pathname.slice(signer.length);
      if (!files.has(path)) return json({ message: "Missing fixture object" }, 404);
      const { expiresIn } = await read();
      const token = randomUUID();
      signedLinks.set(token, { path, expires: clock + expiresIn });
      return json({ signedURL: url.pathname.replace("/storage/v1", "") + "?token=" + token });
    }
    if (url.pathname.startsWith(signer) && request.method === "GET") {
      const signed = signedLinks.get(url.searchParams.get("token"));
      if (!signed || signed.expires <= clock) return json({ message: "Expired" }, 403);
      return response.end(files.get(signed.path));
    }
    if (url.pathname.includes("/object/public/cd-customer-files/")) return json({ message: "Private" }, 404);
    return json([]);
  } catch {
    response.writeHead(500).end();
  }
});

fixture.listen(0, "127.0.0.1");
await once(fixture, "listening");
const fixtureOrigin = "http://127.0.0.1:" + fixture.address().port;
const port = Number(process.env.CD_HTTP_TEST_PORT ?? 39181);
const origin = "http://127.0.0.1:" + port;
const env = {
  PATH: process.env.PATH, SYSTEMROOT: process.env.SYSTEMROOT, TEMP: process.env.TEMP, USERPROFILE: process.env.USERPROFILE,
  NEXT_PUBLIC_SUPABASE_URL: fixtureOrigin, NEXT_PUBLIC_SUPABASE_ANON_KEY: "fixture-anon",
  SUPABASE_SERVICE_ROLE_KEY: "fixture-service", ADMIN_EMAIL: siteAdmin.email, CD_ADMIN_USER_ID: siteAdmin.id,
  NEXT_TELEMETRY_DISABLED: "1",
};
const app = spawn(process.execPath, ["node_modules/next/dist/bin/next", "dev", "-H", "127.0.0.1", "-p", String(port)], {
  env, stdio: ["ignore", "pipe", "pipe"],
});
let output = "";
for (const stream of [app.stdout, app.stderr]) stream.on("data", (chunk) => { output = (output + chunk).slice(-14000); });
const request = (path, options) => fetch(origin + path, { redirect: "manual", ...options, signal: AbortSignal.timeout(30000) });
const bearer = { Authorization: "Bearer shop-fixture" };
try {
  for (let attempt = 0; ; attempt++) {
    if (app.exitCode !== null || attempt >= 90) throw new Error("Local Next server did not start");
    try { await request("/api/img"); break; }
    catch { await new Promise((resolve) => setTimeout(resolve, 500)); }
  }
  assert.equal((await request("/api/orders")).status, 401);
  assert.equal((await request("/api/admin/me", { headers: bearer })).status, 403);
  assert.equal((await request("/api/admin/me", { headers: { Authorization: "Bearer admin-fixture" } })).status, 200);
  assert.equal((await request("/f/aabbccdd.png")).status, 401);
  const image = await request("/api/img?src=%2Fcatalog-fixture.png&w=400");
  assert.equal(image.status, 307);
  assert.equal(image.headers.get("location"), fallbackImage);
  assert.equal((await request("/api/img?src=https%3A%2F%2Fexample.invalid%2Fimage.png&w=400")).status, 400);
  assert.equal(files.size, 0);

  const cart = JSON.stringify({ items: [{ productId: "FIXTURE", quantity: 1, unitPriceUSD: 1 }], addressId: address.id });
  const checkout = { method: "POST", headers: { ...bearer, "Content-Type": "application/json", "Idempotency-Key": randomUUID() }, body: cart };
  const [first, retry] = await Promise.all([request("/api/orders", checkout), request("/api/orders", checkout)]);
  assert.equal(first.status, 200);
  assert.equal(retry.status, 200);
  const order = (await first.json()).order;
  assert.equal(order.id, (await retry.json()).order.id);
  assert.equal(order.totalUSD, 17);
  assert.equal(orders.size, 1);
  assert.equal((await request("/api/orders", { ...checkout, body: cart + " " })).status, 409);
  const other = await request("/api/orders", { headers: { Authorization: "Bearer admin-fixture" } });
  assert.deepEqual((await other.json()).orders, []);

  const png = await sharp({ create: { width: 20, height: 30, channels: 3, background: "red" } }).png().toBuffer();
  const form = new FormData();
  form.set("files", new Blob([png], { type: "image/png" }), "fixture.png");
  const attachment = await request("/api/custom-request", { method: "POST", body: form });
  assert.equal(attachment.status, 200);
  const [signed] = (await attachment.json()).urls;
  const publicUrl = new URL(signed);
  publicUrl.pathname = publicUrl.pathname.replace("/object/sign/", "/object/public/");
  publicUrl.search = "";
  assert.equal((await fetch(publicUrl)).status, 404);
  assert.deepEqual(Buffer.from(await (await fetch(signed)).arrayBuffer()), png);
  clock = 7 * 86400;
  assert.equal((await fetch(signed)).status, 403);

  const avatar = new FormData();
  avatar.set("file", new Blob([png], { type: "image/png" }), "fixture.png");
  for (let i = 0; i < 2; i++) {
    assert.equal((await request("/api/profile/avatar", { method: "POST", headers: bearer, body: avatar })).status, 200);
  }
  const paths = [...files.keys()].filter((path) => path.includes("/avatars/"));
  assert.equal(paths.length, 1);
  assert.equal((await sharp(files.get(paths[0])).metadata()).format, "webp");

  const promo = await Promise.all(Array.from({ length: 13 }, () => request("/api/promocodes?code=FIXTURE")));
  assert.equal(promo.filter((result) => result.status === 200).length, 12);
  assert.equal(promo.find((result) => result.status === 429)?.headers.get("retry-after"), "60");

  console.log("HTTP passed: admin and user boundaries, checkout replay and price trust, private attachments, avatar transforms, image redirect and 429.");
} catch (error) {
  console.error(output);
  throw error;
} finally {
  app.kill();
  fixture.closeAllConnections();
  fixture.close();
}
