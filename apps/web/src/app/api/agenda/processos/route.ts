// The lawsuits "Prazo de um caso" and "Audiência de um caso" are written for (parity TR-041): what is typed (the case's
// number or the lawsuit's) goes in the body, never in the address, where it would reach the logs and the history; the
// person's session reads under the firm's rules. Never cached.
import { NextResponse } from "next/server";
import { readLawsuitChoices } from "../../../../domains/agenda/index.ts";
import { currentClaims } from "../../../../infra/session.ts";

export const dynamic = "force-dynamic";

const PRIVATE = { "cache-control": "no-store" };

export async function POST(request: Request) {
  if (!(request.headers.get("content-type") ?? "").includes("application/json")) {
    return NextResponse.json({ code: "invalid" }, { status: 415, headers: PRIVATE });
  }
  const claims = await currentClaims();
  if (!claims) return NextResponse.json({ code: "no_session" }, { status: 401, headers: PRIVATE });
  const body = (await request.json().catch(() => null)) as { query?: unknown } | null;
  const query = typeof body?.query === "string" ? body.query.trim().slice(0, 40) : "";
  if (!query) return NextResponse.json({ lawsuits: [] }, { headers: PRIVATE });
  const read = await readLawsuitChoices(claims, query).catch(() => null);
  if (!read) return NextResponse.json({ code: "failed" }, { status: 503, headers: PRIVATE });
  if (!read.viewer.ok) return NextResponse.json({ code: read.viewer.code }, { status: 403, headers: PRIVATE });
  return NextResponse.json({ lawsuits: read.lawsuits }, { headers: PRIVATE });
}
