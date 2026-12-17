// The webhook of the firms' ZapSign accounts (parity CA-050): ZapSign signs nothing, so a delivery is taken only when
// it names an envelope OneJur opened that is still open there, and its header carries that connection's secret
// (its hash compared in constant time with the one kept beside the connection). What it says is never the state: the
// envelope is read again from ZapSign. An event of a document OneJur did not open (the firm's own use of its account)
// is answered and forgotten. With the database out, 503, and ZapSign tries again.
import { receiveSignatureHook } from "../../../../domains/casos/index.ts";
import { countFailure } from "../../../../infra/alerts.ts";
import { signatureDeliveries } from "../../../../infra/signatures.ts";

export const dynamic = "force-dynamic";

/** A delivery is a small JSON: anything larger is not ZapSign's. */
const MAX_BYTES = 64_000;

const answer = (status: number) => new Response(null, { status, headers: { "cache-control": "no-store" } });

export async function POST(request: Request) {
  const body = await request.text().catch(() => "");
  if (!body || body.length > MAX_BYTES) return answer(400);
  const zapsign = signatureDeliveries.zapsign;
  const envelope = zapsign.envelopeOf(body);
  if (!envelope) return answer(200);
  const header = request.headers.get(zapsign.header);
  try {
    const outcome = await receiveSignatureHook("zapsign", envelope, (target) => zapsign.takes(body, header, target));
    return answer(outcome === "refused" ? 401 : 200);
  } catch (error) {
    await countFailure("webhook.zapsign", error).catch(() => null);
    return answer(503);
  }
}
