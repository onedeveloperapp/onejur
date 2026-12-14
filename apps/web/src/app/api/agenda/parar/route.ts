// The one-click exit of the e-mail of the morning (parity TR-044; RFC 8058): the mail program posts here when the
// reader presses its own "cancelar inscrição". The token of the e-mail's own link stops that e-mail, and nothing else.
// Followed by a person (or opened by a mail scanner), the address changes nothing and leads to the page where the
// person stops it in one click.
import { NextResponse } from "next/server";
import { stopMorningEmail } from "../../../../domains/agenda/index.ts";

export const dynamic = "force-dynamic";

const PRIVATE = { "cache-control": "no-store" };
const TOKEN = /^[A-Za-z0-9_-]{24,64}$/u;

export async function POST(request: Request) {
  const token = new URL(request.url).searchParams.get("t") ?? "";
  if (!TOKEN.test(token)) return NextResponse.json({ code: "invalid" }, { status: 400, headers: PRIVATE });
  const outcome = await stopMorningEmail(token).catch(() => undefined);
  if (outcome === undefined) return NextResponse.json({ code: "unavailable" }, { status: 503, headers: PRIVATE });
  if (outcome === null) return NextResponse.json({ code: "not_found" }, { status: 404, headers: PRIVATE });
  return NextResponse.json({ ok: true }, { headers: PRIVATE });
}

export function GET(request: Request) {
  const token = new URL(request.url).searchParams.get("t") ?? "";
  const to = TOKEN.test(token) ? `/parar-email/${token}` : "/entrar";
  return new NextResponse(null, {
    status: 303,
    headers: { location: to, ...PRIVATE, "referrer-policy": "no-referrer" },
  });
}
