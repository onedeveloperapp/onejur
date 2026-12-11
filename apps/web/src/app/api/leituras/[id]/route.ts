// A reading of a document, as the form that asked for it waits (parity IA-064; docs/PLANO.md 4.4): the person's
// session reads the row under the policies, so a reading of another firm is not found. Never cached: the form asks
// again while the reading waits, for a limited time after its act.
import { NextResponse } from "next/server";
import { readDocumentRead, readingDown } from "../../../../domains/ia/index.ts";
import { currentClaims } from "../../../../infra/session.ts";

export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/u;
const PRIVATE = { "cache-control": "no-store" };

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const claims = await currentClaims();
  if (!claims) return NextResponse.json({ code: "no_session" }, { status: 401, headers: PRIVATE });
  if (!UUID.test(id)) return NextResponse.json({ code: "reading_not_found" }, { status: 404, headers: PRIVATE });
  const { viewer, read } = await readDocumentRead(claims, id);
  if (!viewer.ok) return NextResponse.json({ code: viewer.code }, { status: 403, headers: PRIVATE });
  if (!read) return NextResponse.json({ code: "reading_not_found" }, { status: 404, headers: PRIVATE });
  // While the AI behind it is down, the reading waits for it to come back: the person reads since when, and the form
  // stops asking.
  const down = read.downSince ? readingDown(read.downSince) : null;
  return NextResponse.json({ status: read.status, result: read.result, code: read.code, down }, { headers: PRIVATE });
}
