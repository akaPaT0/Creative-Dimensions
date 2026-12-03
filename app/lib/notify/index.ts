import "server-only";
import { randomUUID } from "node:crypto";
import { supabaseAdmin } from "@/app/lib/supabase/admin";
import { buildPushPayload, type Announcement, type Broadcast, type Notice, type Platform, type WebKeys } from "./contract";
import { sendFcm } from "./fcm";
import { sendWebPush } from "./web-push";

const BATCH_SIZE = 500;
const FILTER_SIZE = 100;
const CONCURRENCY = 12;
const DEVICE_FIELDS = "id,user_id,platform,token,keys,last_seen_at";
const BROADCASTS = "cd_notify_broadcasts";
const INBOX = "cd_notifications";
const DEVICES = "cd_push_devices";
type Device = {
  id: string;
  user_id: string | null;
  platform: Platform;
  token: string;
  keys: WebKeys | null;
  last_seen_at: string;
};
type Recipient = { id: string; user_id: string };
type Counts = { sent_count: number; failed_count: number };

async function deliver(
  devices: Device[],
  notice: Notice,
  notificationId: (device: Device) => string
): Promise<Counts> {
  const counts: Counts = { sent_count: 0, failed_count: 0 };
  let position = 0;
  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, devices.length) }, async () => {
    while (position < devices.length) {
      const device = devices[position++];
      const payload = buildPushPayload(notificationId(device), notice);
      const result = device.platform === "web"
        ? await sendWebPush(device.token, device.keys, payload)
        : await sendFcm(device.token, payload);
      if (result === "sent") counts.sent_count += 1;
      if (result === "failed" || result === "gone") counts.failed_count += 1;
      if (result === "gone") {
        const { error } = await supabaseAdmin.from(DEVICES)
          .update({ disabled_at: new Date().toISOString() })
          .eq("id", device.id).eq("last_seen_at", device.last_seen_at).is("disabled_at", null);
        if (error) console.error("Unable to disable expired notification device", error.code);
      }
    }
  }));
  return counts;
}

async function deliverToUsers(recipients: Recipient[], notice: Notice, platform?: Platform) {
  for (let offset = 0; offset < recipients.length; offset += FILTER_SIZE) {
    const ids = new Map(recipients.slice(offset, offset + FILTER_SIZE).map((r) => [r.user_id, r.id]));
    let cursor: string | undefined;
    do {
      let query = supabaseAdmin.from(DEVICES).select(DEVICE_FIELDS)
        .in("user_id", [...ids.keys()]).is("disabled_at", null).order("id").limit(BATCH_SIZE);
      if (platform) query = query.eq("platform", platform);
      if (cursor) query = query.gt("id", cursor);
      const { data, error } = await query.returns<Device[]>();
      if (error) throw error;
      await deliver(data, notice, (device) => ids.get(device.user_id!)!);
      cursor = data.length === BATCH_SIZE ? data.at(-1)?.id : undefined;
    } while (cursor);
  }
}

export async function notifyUser(userId: string, notice: Notice, platform?: Platform) {
  const { data, error } = await supabaseAdmin.from(INBOX).insert({ ...notice, user_id: userId })
    .select("id,user_id").single<Recipient>();
  if (error) throw error;
  await deliverToUsers([data], notice, platform);
}

export async function notifyLikers(productId: string, notice: Notice) {
  const { data, error } = await supabaseAdmin.rpc("cd_notify_insert_likers", {
    p_product: productId, p_kind: notice.kind, p_title: notice.title, p_body: notice.body,
    p_url: notice.url, p_image: notice.image_url, p_data: notice.data ?? {},
  }).overrideTypes<Recipient[], { merge: false }>();
  if (error) throw error;
  if (!Array.isArray(data)) throw new Error("Invalid liker notification result");
  await deliverToUsers(data, notice);
}

export async function prepareBroadcast(createdBy: string, announcement: Announcement) {
  const { count, error: lookupError } = await supabaseAdmin.rpc("cd_notify_matching_devices",
    { p_audience: announcement.audience }, { count: "exact" }).select("id").limit(1);
  if (lookupError) throw lookupError;
  const { data, error } = await supabaseAdmin.from(BROADCASTS)
    .insert({ ...announcement, created_by: createdBy, device_count: count ?? 0 })
    .select("*").single<Broadcast>();
  if (error) throw error;
  return data;
}

export async function broadcast(job: Broadcast) {
  const counts: Counts = { sent_count: 0, failed_count: 0 };
  try {
    let afterUser: string | null = null;
    do {
      const { data, error }: { data: string | null; error: unknown } = await supabaseAdmin.rpc("cd_notify_insert_broadcast_page",
        { p_id: job.id, p_after: afterUser });
      if (error) throw error;
      afterUser = data;
    } while (afterUser);

    let afterDevice: string | undefined;
    let deviceCount = 0;
    do {
      let query = supabaseAdmin.rpc("cd_notify_matching_devices", { p_audience: job.audience })
        .select(DEVICE_FIELDS).order("id").limit(BATCH_SIZE);
      if (afterDevice) query = query.gt("id", afterDevice);
      const { data: devices, error } = await query.overrideTypes<Device[], { merge: false }>();
      if (error) throw error;
      if (!Array.isArray(devices)) throw new Error("Invalid broadcast device result");
      const users = [...new Set(devices.flatMap((device) => device.user_id ? [device.user_id] : []))];
      const ids = new Map<string, string>();
      for (let offset = 0; offset < users.length; offset += FILTER_SIZE) {
        const { data, error: inboxError } = await supabaseAdmin.from(INBOX).select("user_id,id")
          .eq("broadcast_id", job.id).in("user_id", users.slice(offset, offset + FILTER_SIZE)).returns<Recipient[]>();
        if (inboxError) throw inboxError;
        for (const item of data) ids.set(item.user_id, item.id);
      }
      const result = await deliver(devices, job, ({ user_id }) => user_id ? ids.get(user_id) ?? job.id : job.id);
      deviceCount += devices.length;
      counts.sent_count += result.sent_count;
      counts.failed_count += result.failed_count;
      afterDevice = devices.length === BATCH_SIZE ? devices.at(-1)?.id : undefined;
    } while (afterDevice);

    const { error } = await supabaseAdmin.from(BROADCASTS).update({
      ...counts,
      device_count: deviceCount,
      status: counts.failed_count > 0 && counts.sent_count === 0 ? "failed" : "sent",
    }).eq("id", job.id);
    if (error) throw error;
  } catch {
    console.error("Notification broadcast failed", job.id);
    const { error } = await supabaseAdmin.from(BROADCASTS).update({ ...counts, status: "failed" }).eq("id", job.id);
    if (error) console.error("Unable to update notification broadcast", error.code);
  }
}

export async function prepareTest(userId: string, notice: Notice, platform?: Platform) {
  let query = supabaseAdmin.from(DEVICES).select(DEVICE_FIELDS)
    .eq("user_id", userId).is("disabled_at", null).order("id").limit(BATCH_SIZE);
  if (platform) query = query.eq("platform", platform);
  const { data, error } = await query.returns<Device[]>();
  if (error) throw error;
  const id = randomUUID();
  return {
    id, device_count: data.length,
    send: () => deliver(data, notice, () => id),
  };
}

export async function purgeNotifications() {
  const { error } = await supabaseAdmin.rpc("cd_notifications_purge");
  if (error) console.error("Notification purge failed", error.code);
}
