// The search at the top of the logged area (parity CA-097; docs/PLANO.md 4.3): what is searched goes in the body,
// never in the address, where it would reach the logs and the history; the person's session reads under the firm's
// rules, people first, then cases, in one transaction. Never cached.
import { NextResponse } from "next/server";
import { searchEverything } from "../../../domains/casos/index.ts";
import { currentClaims } from "../../../infra/session.ts";

export const dynamic = "force-dynamic";

const PRIVATE = { "cache-control": "no-store" };

export async function POST(request: Request) {
  if (!(request.headers.get("content-type") ?? "").includes("application/json")) {
    return NextResponse.json({ code: "invalid" }, { status: 415, headers: PRIVATE });
  }
  const claims = await currentClaims();
  if (!claims) return NextResponse.json({ code: "no_session" }, { status: 401, headers: PRIVATE });
  const body = (await request.json().catch(() => null)) as { query?: unknown } | null;
  const query = typeof body?.query === "string" ? body.query.trim().slice(0, 80) : "";
  if (!query) return NextResponse.json({ people: [], cases: [] }, { headers: PRIVATE });
  const { viewer, found } = await searchEverything(claims, query);
  if (!viewer.ok) return NextResponse.json({ code: viewer.code }, { status: 403, headers: PRIVATE });
  return NextResponse.json(found, { headers: PRIVATE });
}
