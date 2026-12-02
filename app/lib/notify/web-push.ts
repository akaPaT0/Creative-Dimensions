import "server-only";
import { lookup } from "node:dns/promises";
import { Agent } from "node:https";
import ipaddr from "ipaddr.js";
import { sendNotification } from "web-push";
import { webEndpoint, type PushPayload, type WebKeys } from "./contract";

// Endpoints are supplied by clients. Pin HTTPS to public addresses from a single
// resolution, preserving the original TLS hostname and avoiding DNS rebinding.
const agent = new Agent({
  lookup(hostname, options, callback) {
    void lookup(hostname, { all: true, family: options.family }).then((records) => {
      if (!records.length || records.some(({ address }) => ipaddr.process(address).range() !== "unicast")) {
        callback(new Error("Invalid push host"), "", 0);
      } else if (options.all) {
        callback(null, records);
      } else {
        callback(null, records[0].address, records[0].family);
      }
    }).catch(() => callback(new Error("Push host could not be resolved"), "", 0));
  },
});

export async function sendWebPush(token: string, keys: WebKeys | null, payload: PushPayload) {
  const publicKey = process.env.WEB_PUSH_PUBLIC_KEY;
  const privateKey = process.env.WEB_PUSH_PRIVATE_KEY;
  const subject = process.env.WEB_PUSH_SUBJECT;
  if (!publicKey || !privateKey || !subject) return "skipped";
  const endpoint = webEndpoint(token);
  if (!keys || !endpoint) return "failed";
  try {
    await sendNotification({ endpoint: endpoint.href, keys }, JSON.stringify(payload), {
      vapidDetails: { subject, publicKey, privateKey },
      TTL: 3600,
      timeout: 8000,
      agent,
    });
    return "sent";
  } catch (error) {
    const status = (error as { statusCode?: number })?.statusCode;
    return status === 404 || status === 410 ? "gone" : "failed";
  }
}
