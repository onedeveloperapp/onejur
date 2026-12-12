// A suggested answer, as the field waits for it (parity AT-037): the person's session reads the row under the
// policies, so another person's suggestion is not found. Never cached: the field asks again while it waits, for a
// limited time after its act.
import { NextResponse } from "next/server";
import { readSuggestion } from "../../../../domains/atendimento/index.ts";
import { currentClaims } from "../../../../infra/session.ts";

export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/u;
const PRIVATE = { "cache-control": "no-store" };

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const claims = await currentClaims();
  if (!claims) return NextResponse.json({ code: "no_session" }, { status: 401, headers: PRIVATE });
  if (!UUID.test(id)) return NextResponse.json({ code: "suggestion_not_found" }, { status: 404, headers: PRIVATE });
  const { viewer, suggestion } = await readSuggestion(claims, id);
  if (!viewer.ok) return NextResponse.json({ code: viewer.code }, { status: 403, headers: PRIVATE });
  if (!suggestion) return NextResponse.json({ code: "suggestion_not_found" }, { status: 404, headers: PRIVATE });
  return NextResponse.json(suggestion, { headers: PRIVATE });
}
