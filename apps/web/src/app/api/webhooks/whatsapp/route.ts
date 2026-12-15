// The one webhook of WhatsApp's official API, for every firm (parity AT-001): the vendor posts here whatever happens on
// any connected number, and the database routes each event by the number it carries to that number's firm. A delivery
// is read only after its X-Hub-Signature-256 checks over the raw body with the platform's app secret (META_APP_SECRET);
// outside production, one signed by the simulator's secret is the simulator's, which only touches simulated numbers.
// Nothing of what a delivery says is logged, only its code. Before it posts, the vendor checks the address is ours: it
// sends the platform's verify token (META_VERIFY_TOKEN) and expects its challenge back.
import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { receiveDelivery } from "../../../../domains/atendimento/index.ts";

export const dynamic = "force-dynamic";
// A piece of shared history is thousands of messages in one delivery.
export const maxDuration = 60;

const same = (given: string, wanted: string): boolean => {
  const a = Buffer.from(given);
  const b = Buffer.from(wanted);
  return a.length === b.length && timingSafeEqual(a, b);
};

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const token = process.env.META_VERIFY_TOKEN?.trim();
  const challenge = params.get("hub.challenge") ?? "";
  if (
    !token ||
    params.get("hub.mode") !== "subscribe" ||
    !same(params.get("hub.verify_token") ?? "", token) ||
    !/^[A-Za-z0-9_-]{1,200}$/u.test(challenge)
  ) {
    return new NextResponse("Forbidden", { status: 403 });
  }
  return new NextResponse(challenge, { status: 200, headers: { "content-type": "text/plain" } });
}

export async function POST(request: NextRequest) {
  let raw: string;
  try {
    raw = await request.text();
  } catch {
    return new NextResponse("unreadable", { status: 400 });
  }
  const signature = request.headers.get("x-hub-signature-256");
  let outcome = await receiveDelivery("meta", raw, signature);
  if (!outcome.ok && outcome.code === "unsigned") outcome = await receiveDelivery("simulator", raw, signature);
  if (outcome.ok) return NextResponse.json({ received: true });
  if (outcome.code !== "unsigned")
    console.warn(JSON.stringify({ event: "whatsapp_webhook_not_taken", code: outcome.code }));
  // Every write is idempotent, so a delivery that failed is asked for again by the vendor, and repeats nothing.
  const status = outcome.code === "unsigned" ? 401 : outcome.code === "unreadable" ? 400 : 500;
  return new NextResponse(outcome.code, { status });
}
