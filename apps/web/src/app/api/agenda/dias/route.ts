// Another month of the Agenda (parity TR-040; docs/PLANO.md 4.3: a read is never a server action), asked by the
// calendar when it moves past the days it holds: the days from `de` to `ate` (at most 62), under the person's session
// and the firm's rules, as the database answers them. Never cached.
import { NextResponse } from "next/server";
import { readAgendaDays } from "../../../../domains/agenda/index.ts";
import { currentClaims } from "../../../../infra/session.ts";

export const dynamic = "force-dynamic";

const PRIVATE = { "cache-control": "no-store" };
const DAY = /^\d{4}-\d{2}-\d{2}$/u;

export async function GET(request: Request) {
  const claims = await currentClaims();
  if (!claims) return NextResponse.json({ code: "no_session" }, { status: 401, headers: PRIVATE });
  const url = new URL(request.url);
  const from = url.searchParams.get("de") ?? "";
  const to = url.searchParams.get("ate") ?? "";
  if (!DAY.test(from) || !DAY.test(to))
    return NextResponse.json({ code: "invalid_range" }, { status: 400, headers: PRIVATE });
  const read = await readAgendaDays(claims, from, to).catch(() => null);
  if (!read) return NextResponse.json({ code: "failed" }, { status: 503, headers: PRIVATE });
  if (!read.viewer.ok || !read.days)
    return NextResponse.json({ code: read.viewer.code }, { status: 403, headers: PRIVATE });
  return NextResponse.json(read.days, { headers: PRIVATE });
}
