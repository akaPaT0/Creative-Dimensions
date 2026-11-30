import { createHash } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

const mode = process.argv[2] ?? "--inventory";
if (!["--inventory", "--copy", "--verify"].includes(mode)) {
  throw new Error("Expected --inventory, --copy or --verify");
}

const origin = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!origin || !key) throw new Error("Supply Supabase URL and service credentials through the environment");
if (mode !== "--inventory" && process.env.CD_STORAGE_MIGRATION_ORIGIN !== origin) {
  throw new Error("Set CD_STORAGE_MIGRATION_ORIGIN to the exact approved target before copying");
}

const client = createClient(origin, key, { auth: { persistSession: false, autoRefreshToken: false } });
const publicBucket = client.storage.from("product_images");
const privateBucket = client.storage.from("cd-customer-files");
const prefixes = ["custom-requests", "order-previews"];
const source = publicBucket;
const destination = privateBucket;
const results = { objects: 0, verified: 0, copied: 0, failed: 0, excluded: 0, bytes: 0 };

async function digest(blob) {
  return createHash("sha256").update(new Uint8Array(await blob.arrayBuffer())).digest("hex");
}

for (const prefix of prefixes) {
  for (let offset = 0; ; offset += 100) {
    const { data, error } = await source.list(prefix, { limit: 100, offset, sortBy: { column: "name", order: "asc" } });
    if (error) throw new Error("Source inventory failed");
    for (const object of data) {
      if (!object.id || !/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,127}$/.test(object.name) || object.name.includes("..")) {
        results.excluded++;
        continue;
      }
      results.objects++;
      results.bytes += Number(object.metadata?.size ?? 0);
      if (mode === "--inventory") continue;

      const path = prefix + "/" + object.name;
      try {
        const { data: original, error: readError } = await source.download(path);
        if (readError || !original) throw new Error("Could not read source");
        const existing = await destination.download(path);
        if (existing.error && mode === "--copy") {
          const { error: copyError } = await destination.upload(path, original, {
            contentType: object.metadata?.mimetype ?? original.type ?? "application/octet-stream",
            cacheControl: "0",
            upsert: false,
          });
          if (copyError) throw new Error("Copy failed");
          results.copied++;
        }
        const { data: copy, error: verifyError } = await destination.download(path);
        if (verifyError || !copy || await digest(original) !== await digest(copy)) {
          throw new Error("Hash verification failed");
        }
        results.verified++;
      } catch {
        results.failed++;
      }
    }
    if (data.length < 100) break;
  }
}

console.log(JSON.stringify(results));
if (results.failed) process.exitCode = 1;
