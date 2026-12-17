// The webhook of the firms' D4Sign accounts (parity CA-050): each document OneJur opens there points its webhook at
// this address with OneJur's envelope and the connection's secret (d4signWebhookUrl), since D4Sign's own signature of a
// delivery takes a third key of the account. A delivery is taken only when the envelope is open at D4Sign, the key's
// hash is the one kept beside the connection (compared in constant time) and it names that envelope's document; what
// it says is never the state: the envelope is read again from D4Sign. D4Sign posts a form; a JSON body is read too.
// With the database out, 503, and D4Sign tries again.
import { receiveSignatureHook } from "../../../../domains/casos/index.ts";
import { countFailure } from "../../../../infra/alerts.ts";
import { signatureDeliveries } from "../../../../infra/signatures.ts";

export const dynamic = "force-dynamic";

const answer = (status: number) => new Response(null, { status, headers: { "cache-control": "no-store" } });

async function fieldsOf(request: Request): Promise<Record<string, unknown> | null> {
  const type = request.headers.get("content-type") ?? "";
  try {
    if (type.includes("application/json")) {
      const body: unknown = await request.json();
      return typeof body === "object" && body !== null ? (body as Record<string, unknown>) : null;
    }
    const form = await request.formData();
    return Object.fromEntries([...form.entries()].map(([name, value]) => [name, String(value)]));
  } catch {
    return null;
  }
}

export async function POST(request: Request) {
  const url = new URL(request.url);
  const envelope = url.searchParams.get("envelope") ?? "";
  const key = url.searchParams.get("key");
  const fields = await fieldsOf(request);
  const d4sign = signatureDeliveries.d4sign;
  const document = fields ? d4sign.documentOf(fields) : null;
  if (!document) return answer(400);
  try {
    const outcome = await receiveSignatureHook("d4sign", envelope, (target) => d4sign.takes(document, key, target));
    return answer(outcome === "refused" ? 401 : 200);
  } catch (error) {
    await countFailure("webhook.d4sign", error).catch(() => null);
    return answer(503);
  }
}
