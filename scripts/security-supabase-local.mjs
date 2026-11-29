import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import sharp from "sharp";

const endpoint = process.env.NEXT_PUBLIC_SUPABASE_URL;
const location = new URL(endpoint);
assert.equal(process.env.CD_DISPOSABLE_SUPABASE, "1");
assert.equal(location.protocol, "http:");
assert.equal(location.hostname, "127.0.0.1");
assert.equal(location.port, "55441");

const envAuth = { auth: { persistSession: false, autoRefreshToken: false } };
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const service = createClient(endpoint, serviceKey, envAuth);
const password = randomUUID();
const tag = randomUUID();
async function account(label) {
  const email = label + "-" + tag + "@example.com";
  const created = await service.auth.admin.createUser({ email, password, email_confirm: true });
  assert.ok(created.data.user, "Fixture account could not be created");
  const client = createClient(endpoint, anonKey, envAuth);
  const login = await client.auth.signInWithPassword({ email, password });
  assert.ok(login.data.session, "GoTrue sign-in failed");
  assert.equal((await client.auth.getUser()).data.user?.id, created.data.user.id);
  return { client, email, id: created.data.user.id, session: login.data.session };
}
const customer = await account("customer");
const other = await account("canvas");
const admin = await account("admin");
const address = await service.from("user_addresses").insert({
  user_id: customer.id, label: "Test", full_name: "Test", phone: "12345678",
  line1: "Test", city: "Test", state: "", postal_code: "", is_default: true,
}).select("id").single();
assert.ok(address.data, "Fixture address was not created (" + address.error?.code + ")");

const env = {
  PATH: process.env.PATH, SYSTEMROOT: process.env.SYSTEMROOT, TEMP: process.env.TEMP, USERPROFILE: process.env.USERPROFILE,
  NEXT_PUBLIC_SUPABASE_URL: endpoint, NEXT_PUBLIC_SUPABASE_ANON_KEY: anonKey,
  SUPABASE_SERVICE_ROLE_KEY: serviceKey, ADMIN_EMAIL: admin.email, CD_ADMIN_USER_ID: admin.id,
  NEXT_TELEMETRY_DISABLED: "1", VERCEL: "1",
};
const hostname = "127.0.0.1";
const port = "39183";
const origin = "http://" + hostname + ":" + port;
const run = (args, extraEnv = {}) =>
  spawn(process.execPath, args, { env: { ...env, ...extraEnv }, stdio: ["ignore", "pipe", "pipe"] });
const app = run(["node_modules/next/dist/bin/next", "dev", "-H", hostname, "-p", port]);
let output = "";
for (const pipe of [app.stdout, app.stderr]) pipe.on("data", (chunk) => { output = (output + chunk).slice(-14000); });
const ip = "2001:db8::" + tag.slice(0, 4) + ":" + tag.slice(4, 8);
const request = (path, args) => fetch(origin + path, {
  redirect: "manual", ...args,
  headers: { "x-vercel-forwarded-for": ip, ...args?.headers },
  signal: AbortSignal.timeout(30000),
});
const bearer = (person) => ({ Authorization: "Bearer " + person.session.access_token });

async function migrate(mode) {
  const command = run(["scripts/migrate-customer-files.mjs", mode], { CD_STORAGE_MIGRATION_ORIGIN: endpoint });
  let result = "";
  command.stdout.on("data", (chunk) => { result += chunk; });
  command.stderr.resume();
  const code = await new Promise((resolve) => command.on("close", resolve));
  assert.equal(code, 0, "Fixture attachment migration failed");
  return JSON.parse(result);
}

try {
  for (let tries = 0; ; tries++) {
    if (app.exitCode !== null || tries > 90) throw new Error("Local Next server failed");
    try { await request("/api/img"); break; }
    catch { await new Promise((resolve) => setTimeout(resolve, 500)); }
  }
  assert.equal((await request("/api/orders")).status, 401);
  assert.equal((await request("/api/admin/me", { headers: bearer(customer) })).status, 403);
  assert.equal((await request("/api/admin/me", { headers: bearer(admin) })).status, 200);
  const wrongPassword = await customer.client.auth.signInWithPassword({ email: customer.email, password: "wrong-fixture-password" });
  assert.ok(wrongPassword.error);

  const orderKey = randomUUID();
  const image = await sharp({ create: { width: 18, height: 24, channels: 3, background: "green" } }).png().toBuffer();
  const body = JSON.stringify({ items: [{
    productId: "FIXTURE", quantity: 1, previewImageUrl: "data:image/png;base64," + image.toString("base64"),
    customization: { summary: "Fixture preview", slots: [{ slot: "A", label: "Body", filamentId: "fixture", colorValue: "#00FF00" }] },
  }], addressId: address.data.id });
  const place = (key) => request("/api/orders", {
    method: "POST", headers: { ...bearer(customer), "Content-Type": "application/json", "Idempotency-Key": key }, body,
  });
  const concurrent = await Promise.all(Array.from({ length: 5 }, () => place(orderKey)));
  assert.deepEqual(concurrent.map((result) => result.status), Array(5).fill(200));
  const rows = await Promise.all(concurrent.map((result) => result.json()));
  assert.equal(new Set(rows.map((row) => row.order.id)).size, 1);
  assert.equal(rows[0].order.totalUSD, 17);
  let previewUrl;
  for (let tries = 0; tries < 15; tries++) {
    const list = await request("/api/orders", { headers: bearer(customer) });
    const current = (await list.json()).orders.find((order) => order.id === rows[0].order.id);
    const url = current?.items[0]?.previewImageUrl;
    if (url?.includes("/object/sign/")) { previewUrl = url; break; }
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  assert.ok(previewUrl, "A private order preview was not available");
  const previewBytes = Buffer.from(await (await fetch(previewUrl)).arrayBuffer());
  assert.equal((await sharp(previewBytes).metadata()).format, "webp");
  const more = await Promise.all(Array.from({ length: 4 }, () => place(randomUUID())));
  assert.equal(more.filter((result) => result.status === 200).length, 2);
  assert.equal(more.filter((result) => result.status === 429).length, 2);
  assert.deepEqual((await other.client.from("orders").select("id")).data, []);
  assert.equal((await other.client.from("orders").select("id").eq("id", rows[0].order.id)).data?.length, 0);
  assert.equal((await request("/api/invoices/" + rows[0].order.id, { headers: bearer(other) })).status, 404);
  const adminStats = await request("/api/admin/analytics", { headers: bearer(admin) });
  assert.equal(adminStats.status, 200);
  const users = (await adminStats.json()).users.map((user) => user.id);
  assert.ok(users.includes(customer.id));
  assert.ok(!users.includes(other.id));

  const oldPath = "custom-requests/old-fixture-" + tag + ".png";
  assert.equal((await service.storage.from("product_images").upload(oldPath, image, { contentType: "image/png" })).error, null);
  const copied = await migrate("--copy");
  assert.ok(copied.copied >= 1 && copied.verified === copied.objects);
  assert.equal((await migrate("--verify")).failed, 0);
  assert.equal((await request("/f/" + oldPath.split("/")[1], { headers: bearer(other) })).status, 403);
  const legacy = await request("/f/" + oldPath.split("/")[1], { headers: bearer(admin) });
  assert.equal(legacy.status, 302);
  assert.deepEqual(Buffer.from(await (await fetch(legacy.headers.get("location"))).arrayBuffer()), image);

  const form = new FormData();
  form.set("files", new Blob([image], { type: "image/png" }), "fixture.png");
  const upload = await request("/api/custom-request", { method: "POST", body: form });
  assert.equal(upload.status, 200);
  const [link] = (await upload.json()).urls;
  assert.deepEqual(Buffer.from(await (await fetch(link)).arrayBuffer()), image);
  const signedUrl = new URL(link);
  const path = decodeURIComponent(signedUrl.pathname.split("/cd-customer-files/")[1]);
  const denied = await other.client.storage.from("cd-customer-files").download(path);
  assert.ok(denied.error);
  const publicUrl = service.storage.from("cd-customer-files").getPublicUrl(path).data.publicUrl;
  assert.equal((await fetch(publicUrl)).ok, false);
  const short = await service.storage.from("cd-customer-files").createSignedUrl(path, 1);
  assert.equal(short.error, null);
  await new Promise((resolve) => setTimeout(resolve, 2200));
  assert.equal((await fetch(short.data.signedUrl, { cache: "no-store" })).ok, false);

  const avatar = new FormData();
  avatar.set("file", new Blob([image], { type: "image/png" }), "avatar.png");
  const savedAvatar = await request("/api/profile/avatar", { method: "POST", body: avatar, headers: bearer(customer) });
  assert.equal(savedAvatar.status, 200);
  const stored = await fetch((await savedAvatar.json()).url);
  assert.equal((await sharp(Buffer.from(await stored.arrayBuffer())).metadata()).format, "webp");

  const unauthenticated = createClient(endpoint, anonKey, envAuth);
  assert.ok((await unauthenticated.rpc("cd_consume_rate_limit", {
    p_scope: "fixture", p_subject: "a".repeat(64), p_limit: 4, p_seconds: 60,
  })).error);
  const promo = await Promise.all(Array.from({ length: 13 }, () => request("/api/promocodes?code=FIXTURE")));
  assert.equal(promo.filter((result) => result.status === 200).length, 12);
  assert.equal(promo.filter((result) => result.status === 429).length, 1);

  const refreshToken = other.session.refresh_token;
  assert.equal((await other.client.auth.signOut()).error, null);
  assert.ok((await other.client.auth.refreshSession({ refresh_token: refreshToken })).error);
  console.log("Local Supabase passed: password sign-in/sign-out, owner isolation, login boundary, concurrent checkout and quotas, scoped analytics, attachment migration and expiry, avatar processing and limiter RPC permissions.");
} catch (error) {
  // Development server logs contain synthetic records only. Avoid printing response URLs or credentials.
  console.error(output.replaceAll(anonKey, "[redacted]").replaceAll(serviceKey, "[redacted]"));
  throw error;
} finally {
  app.kill();
}
