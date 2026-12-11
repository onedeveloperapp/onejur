// The webhook of OneJur's own subscription at Asaas (parity ID-050; docs/PLANO.md 4.5): the token checked in constant
// time, the event read with no network, kept once by its id with its work enqueued in the same transaction, and 200
// answered only once it is kept. With the database out the provider is told 503 and tries again; fifteen failures in a
// row may pause its queue, which the operator then resumes in the provider's panel.
import { readEvent, TOKEN_HEADER, tokenOk } from "@onejur/billing";
import { receiveBillingEvent } from "../../../../domains/escritorio/index.ts";
import { countFailure } from "../../../../infra/alerts.ts";
import { webhookToken } from "../../../../infra/billing.ts";

export const dynamic = "force-dynamic";

const answer = (status: number) => new Response(null, { status, headers: { "cache-control": "no-store" } });

export async function POST(request: Request) {
  if (!tokenOk(request.headers.get(TOKEN_HEADER), webhookToken())) return answer(401);
  const body = (await request.json().catch(() => null)) as { event?: unknown } | null;
  const event = readEvent(body);
  if (!event || typeof body?.event !== "string") return answer(400);
  try {
    await receiveBillingEvent("asaas", body.event, event);
    return answer(200);
  } catch (error) {
    await countFailure("webhook.asaas", error).catch(() => null);
    return answer(503);
  }
}
