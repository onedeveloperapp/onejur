// OneJur's service worker (parity AT-054), served at the root so it covers every page of the app: it shows the short
// notice the worker encrypted for this device and opens what it points at. It keeps nothing and answers no request of
// the pages: it is here for the notices alone. A notice of a conversation is not shown while the attendance is in
// front of the person, which says it itself. Each notice carries the square mark the brand's script derives.
import { BRAND_IMAGES } from "../../ui/brand-icons.ts";

const SCRIPT = `
self.addEventListener("install", () => { self.skipWaiting(); });
self.addEventListener("activate", (event) => { event.waitUntil(self.clients.claim()); });

function hrefOf(value) {
  return typeof value === "string" && value.startsWith("/") && !value.startsWith("//") ? value : "/atendimento";
}

self.addEventListener("push", (event) => {
  let data = {};
  try { data = event.data ? event.data.json() : {}; } catch { data = {}; }
  const title = typeof data.title === "string" && data.title ? data.title : "OneJur";
  const body = typeof data.body === "string" ? data.body : "";
  const tag = typeof data.tag === "string" && data.tag ? data.tag : "onejur";
  const href = hrefOf(data.href);
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    const watching = windows.some((client) => {
      try {
        return client.focused && client.visibilityState === "visible" && new URL(client.url).pathname === "/atendimento";
      } catch { return false; }
    });
    if (watching && tag.startsWith("c")) return;
    await self.registration.showNotification(title, { body, tag, renotify: true, icon: ${JSON.stringify(BRAND_IMAGES.mark192)}, data: { href } });
  })());
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const href = hrefOf(event.notification.data && event.notification.data.href);
  event.waitUntil((async () => {
    const target = new URL(href, self.location.origin).href;
    const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const client of windows) {
      if (new URL(client.url).origin !== self.location.origin) continue;
      await client.focus();
      if ("navigate" in client) await client.navigate(target).catch(() => undefined);
      return;
    }
    await self.clients.openWindow(target);
  })());
});
`;

export function GET(): Response {
  return new Response(SCRIPT, {
    headers: {
      "Content-Type": "text/javascript; charset=utf-8",
      "Cache-Control": "no-cache",
      "Service-Worker-Allowed": "/",
    },
  });
}
