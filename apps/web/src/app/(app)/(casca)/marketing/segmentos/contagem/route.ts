// How many people a segment's filters hold now (parity MK-029), asked by the segment's panel a moment after each change:
// the filters go in the body, never in the address; the person's session reads under the database's rules (who makes
// segments, the term accepted, filters that fit). A read, never a server action (docs/PLANO.md 4.3). Never cached.
import { NextResponse } from "next/server";
import { countSegment } from "../../../../../../domains/marketing/index.ts";
import { refusalCode } from "../../../../../../infra/action.ts";
import { currentClaims } from "../../../../../../infra/session.ts";

export const dynamic = "force-dynamic";

const PRIVATE = { "cache-control": "no-store" };

export async function POST(request: Request) {
  if (!(request.headers.get("content-type") ?? "").startsWith("application/json")) {
    return NextResponse.json({ code: "invalid" }, { status: 415, headers: PRIVATE });
  }
  const claims = await currentClaims();
  if (!claims) return NextResponse.json({ code: "no_session" }, { status: 401, headers: PRIVATE });
  const body = (await request.json().catch(() => null)) as { filters?: unknown } | null;
  const filters = body?.filters;
  if (!filters || typeof filters !== "object" || Array.isArray(filters) || JSON.stringify(filters).length > 8000) {
    return NextResponse.json({ code: "invalid" }, { status: 400, headers: PRIVATE });
  }
  const read = await countSegment(claims, filters).catch((error: unknown) => ({ code: refusalCode(error) }));
  if ("code" in read) return NextResponse.json({ code: read.code }, { status: 503, headers: PRIVATE });
  if (!read.viewer.ok) return NextResponse.json({ code: read.viewer.code }, { status: 403, headers: PRIVATE });
  const answer = read.answer;
  if (!answer) return NextResponse.json({ code: "failed" }, { status: 503, headers: PRIVATE });
  if (!answer.ok) return NextResponse.json({ code: answer.code }, { status: 403, headers: PRIVATE });
  return NextResponse.json({ count: answer.count }, { headers: PRIVATE });
}
