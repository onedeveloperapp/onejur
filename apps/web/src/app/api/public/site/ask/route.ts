// The edge's question before it asks a certificate for a name (parity MK-061; Caddy's on-demand TLS, "ask"): 200 for
// a published site's label on the platform's domain or a firm's own domain OneJur saw pointing at its site, 404 for any
// other name, so nobody makes the edge ask certificates for names that are not a firm's site. It answers nothing of
// whose the name is, and is never cached.
import { siteHostAllowed } from "../../../../../domains/marketing/index.ts";

export const dynamic = "force-dynamic";

const NAME = /^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?(\.[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?)+$/u;
const PLAIN = { "cache-control": "no-store", "content-type": "text/plain; charset=utf-8" };

export async function GET(request: Request) {
  const host = (new URL(request.url).searchParams.get("domain") ?? "").trim().toLowerCase().replace(/\.$/u, "");
  if (host.length > 253 || !NAME.test(host)) return new Response("no", { status: 400, headers: PLAIN });
  const allowed = await siteHostAllowed(host).catch(() => false);
  return new Response(allowed ? "ok" : "no", { status: allowed ? 200 : 404, headers: PLAIN });
}
