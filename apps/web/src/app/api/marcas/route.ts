// The re-read of the marks (docs/PLANO.md 4.4): what a screen asks when it has no socket, comes back to the tab, or
// every minute with the socket. A GET through the interceptor, which renews the session when it expired.
import { NextResponse } from "next/server";
import { readMarks } from "../../../domains/plataforma/index.ts";
import { currentClaims } from "../../../infra/session.ts";

export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/u;

export async function GET(request: Request) {
  const claims = await currentClaims();
  if (!claims) return NextResponse.json({ code: "no_session" }, { status: 401 });
  const asked = new URL(request.url).searchParams.get("caso");
  const caseId = asked && UUID.test(asked) ? asked : null;
  const { viewer, marks } = await readMarks(claims, caseId);
  if (!viewer.ok) return NextResponse.json({ code: viewer.code }, { status: 403 });
  return NextResponse.json(marks ?? {}, { headers: { "cache-control": "no-store" } });
}
