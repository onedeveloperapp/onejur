// A test conversation of the attendant's test phone, as the phone waits for the answer (parity AT-038): the person's
// session reads the row under the policies, so another person's test is not found. Never cached: the phone asks again
// while the answer waits, for a limited time after its act.
import { NextResponse } from "next/server";
import { readAttendantTest } from "../../../../domains/atendimento/index.ts";
import { currentClaims } from "../../../../infra/session.ts";

export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/u;
const PRIVATE = { "cache-control": "no-store" };

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const claims = await currentClaims();
  if (!claims) return NextResponse.json({ code: "no_session" }, { status: 401, headers: PRIVATE });
  if (!UUID.test(id)) return NextResponse.json({ code: "test_not_found" }, { status: 404, headers: PRIVATE });
  const { viewer, test } = await readAttendantTest(claims, id);
  if (!viewer.ok) return NextResponse.json({ code: viewer.code }, { status: 403, headers: PRIVATE });
  if (!test) return NextResponse.json({ code: "test_not_found" }, { status: 404, headers: PRIVATE });
  return NextResponse.json(test, { headers: PRIVATE });
}
