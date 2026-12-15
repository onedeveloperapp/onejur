// The worker's door for what the platform's OpenWA delivers (the user, 2026-12-15: WhatsApp Web is the way of the
// pilot): OpenWA posts each event of a session to OPENWA_WEBHOOK_URL, on the VPS's own network, never from outside
// (the door opens no port on the server, and OpenWA reaches it by the service's name, which its SSRF guard lets by
// SSRF_ALLOWED_HOSTS). A delivery is read only after its X-OpenWA-Signature checks over the raw body with the
// platform's secret; what it says is applied by the same rules the official API's deliveries go through
// (worker.openwa_deliver, over api.whatsapp_deliver), which touch only numbers of WhatsApp Web. A delivery that could not be applied answers 503,
// and OpenWA brings it again; every write is idempotent. Nothing of what a delivery says is logged, only counts.
import { parseOpenWaDelivery, verifyOpenWaSignature } from "@onejur/whatsapp/providers/openwa";
import { createServer, type IncomingMessage, type Server } from "node:http";
import type { Sql } from "postgres";
import type { Log } from "./types.ts";

/** A delivery past this is refused: OpenWA inlines a media of 1 MiB at most (WEBHOOK_MEDIA_INLINE_MAX_BYTES). */
const MOST_BYTES = 8 * 1024 * 1024;

export type IngressAnswer = { status: number; body: string; applied?: number };

/** Reads what one delivery says and applies it: the door's whole work, apart from the HTTP around it. */
export async function takeOpenWaDelivery(
  sql: Sql,
  secret: string,
  raw: string,
  signature: string | null,
): Promise<IngressAnswer> {
  if (!verifyOpenWaSignature(raw, signature, secret)) return { status: 401, body: "unsigned" };
  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return { status: 400, body: "unreadable" };
  }
  const events = parseOpenWaDelivery(body);
  if (events.length === 0) return { status: 200, body: "ok", applied: 0 };
  try {
    const [row] = await sql.begin(
      (tx) => tx<{ n: number }[]>`select worker.openwa_deliver(${tx.json(events as never)}::jsonb) as n`,
    );
    return { status: 200, body: "ok", applied: Number(row?.n ?? 0) };
  } catch {
    return { status: 503, body: "not_applied" };
  }
}

function readBody(request: IncomingMessage): Promise<string | null> {
  return new Promise((resolve) => {
    const chunks: Buffer[] = [];
    let size = 0;
    request.on("data", (chunk: Buffer) => {
      size += chunk.length;
      if (size > MOST_BYTES) {
        resolve(null);
        request.destroy();
        return;
      }
      chunks.push(chunk);
    });
    request.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    request.on("error", () => resolve(null));
  });
}

/** The door, listening on the port of OPENWA_WEBHOOK_URL inside the services' network; null where OpenWA is not set. */
export function startOpenWaIngress(input: { sql: Sql; url: string; secret: string; log: Log }): Server | null {
  let address: URL;
  try {
    address = new URL(input.url);
  } catch {
    input.log("openwa_ingress_off", { reason: "url_invalid" });
    return null;
  }
  const port = Number(address.port || 80);
  const server = createServer((request, response) => {
    const answer = (status: number, body: string) => {
      response.writeHead(status, { "content-type": "text/plain" });
      response.end(body);
    };
    if (request.method !== "POST" || (request.url ?? "").split("?")[0] !== address.pathname) {
      answer(404, "not_found");
      return;
    }
    void readBody(request).then(async (raw) => {
      if (raw === null) {
        answer(413, "too_large");
        return;
      }
      const header = request.headers["x-openwa-signature"];
      const taken = await takeOpenWaDelivery(input.sql, input.secret, raw, typeof header === "string" ? header : null);
      if (taken.status !== 200) input.log("openwa_delivery_not_taken", { status: taken.status, code: taken.body });
      answer(taken.status, taken.body);
    });
  });
  server.requestTimeout = 30_000;
  server.listen(port, "0.0.0.0", () => input.log("openwa_ingress", { port }));
  return server;
}
