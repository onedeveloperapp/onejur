// The browser's notices from the worker (parity AT-054): a short text encrypted for each device where a person allowed
// them (infra/push/web-push.ts, the standard alone), so it reaches a phone with the screen closed. Without the
// application server's pair (VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY) nothing is sent and nothing breaks: the bell rings.
import { encryptPushPayload, pushOutcomeOf, vapidAuthorization, type VapidKeys } from "./web-push.ts";

export interface PushNotice {
  title: string;
  body: string;
  href: string;
  /** Groups the notices of one thing: a newer one replaces the older on the device. */
  tag: string;
}

export interface PushDevice {
  id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
}

/** How long a push service keeps a notice for a device that is off. */
const TTL_SECONDS = 4 * 60 * 60;
const SEND_TIMEOUT_MS = 8_000;
const BODY_MAX = 140;

function vapid(): { keys: VapidKeys; subject: string } | null {
  const publicKey = process.env.VAPID_PUBLIC_KEY?.trim();
  const privateKey = process.env.VAPID_PRIVATE_KEY?.trim();
  const subject = process.env.VAPID_SUBJECT?.trim() ?? "";
  if (!publicKey || !privateKey || !/^(mailto:|https:\/\/)/u.test(subject)) return null;
  return { keys: { publicKey, privateKey }, subject };
}

/** The key the browser subscribes with, or null when this environment sends no notices. */
export function pushPublicKey(): string | null {
  const key = process.env.VAPID_PUBLIC_KEY?.trim();
  return key && /^[A-Za-z0-9_-]{80,100}$/u.test(key) ? key : null;
}

/** A text cut to what a notice carries, on a word where one is near. */
export function clipNotice(text: string, max = BODY_MAX): string {
  const clean = text.replace(/\s+/gu, " ").trim();
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max - 1);
  const space = cut.lastIndexOf(" ");
  return `${space > max * 0.6 ? cut.slice(0, space) : cut}…`;
}

/** Sends a notice to each device; never throws. Answers each device's outcome. */
export async function sendPush(
  devices: readonly PushDevice[],
  notice: PushNotice,
): Promise<{ id: string; outcome: "ok" | "gone" | "failed" }[]> {
  const config = vapid();
  if (!config || devices.length === 0) return [];
  const payload = Buffer.from(
    JSON.stringify({ title: notice.title, body: clipNotice(notice.body), href: notice.href, tag: notice.tag }),
    "utf8",
  );
  const expiresAt = Math.floor(Date.now() / 1000) + 12 * 60 * 60;
  return Promise.all(
    devices.map(async (device) => {
      try {
        const response = await fetch(device.endpoint, {
          method: "POST",
          headers: {
            TTL: String(TTL_SECONDS),
            Urgency: "high",
            Topic: notice.tag.replace(/[^A-Za-z0-9_-]/gu, "").slice(0, 32) || "onejur",
            "Content-Type": "application/octet-stream",
            "Content-Encoding": "aes128gcm",
            Authorization: vapidAuthorization({
              endpoint: device.endpoint,
              keys: config.keys,
              subject: config.subject,
              expiresAt,
            }),
          },
          body: new Uint8Array(encryptPushPayload({ payload, p256dh: device.p256dh, auth: device.auth })),
          signal: AbortSignal.timeout(SEND_TIMEOUT_MS),
        });
        return { id: device.id, outcome: pushOutcomeOf(response.status) };
      } catch {
        return { id: device.id, outcome: "failed" as const };
      }
    }),
  );
}
