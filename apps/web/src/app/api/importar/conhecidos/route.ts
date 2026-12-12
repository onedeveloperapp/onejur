// Which lawsuits of a spreadsheet the firm already has (parity CA-087; docs/PLANO.md 4.3): the import's screen asks
// before it shows what each line would do. The numbers go in the body, never in the address; the person's session
// reads under the firm's rules, a thousand numbers a call. Never cached.
import { NextResponse } from "next/server";
import { readKnownLawsuits } from "../../../../domains/casos/index.ts";
import { currentClaims } from "../../../../infra/session.ts";

export const dynamic = "force-dynamic";

const PRIVATE = { "cache-control": "no-store" };

export async function POST(request: Request) {
  if (!(request.headers.get("content-type") ?? "").includes("application/json")) {
    return NextResponse.json({ code: "invalid" }, { status: 415, headers: PRIVATE });
  }
  const claims = await currentClaims();
  if (!claims) return NextResponse.json({ code: "no_session" }, { status: 401, headers: PRIVATE });
  const body = (await request.json().catch(() => null)) as { cnjs?: unknown } | null;
  const cnjs = Array.isArray(body?.cnjs)
    ? body.cnjs.filter((cnj): cnj is string => typeof cnj === "string" && /^[0-9]{20}$/u.test(cnj)).slice(0, 1000)
    : [];
  if (cnjs.length === 0) return NextResponse.json({ known: [] }, { headers: PRIVATE });
  const read = await readKnownLawsuits(claims, cnjs).catch(() => null);
  if (!read) return NextResponse.json({ code: "failed" }, { status: 500, headers: PRIVATE });
  if (!read.viewer.ok) return NextResponse.json({ code: read.viewer.code }, { status: 403, headers: PRIVATE });
  return NextResponse.json({ known: read.known }, { headers: PRIVATE });
}
