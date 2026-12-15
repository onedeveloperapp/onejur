// A task OneJur proposes from a conversation, as the panel waits for it (parity TR-A03): the person's session reads the
// row, which only who asked for it reads, so another person's proposal is not found. Never cached: the panel asks again
// while the proposal waits, for a limited time after its act.
import { NextResponse } from "next/server";
import { readTaskProposal } from "../../../../../domains/tarefas/index.ts";
import { currentClaims } from "../../../../../infra/session.ts";

export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/u;
const PRIVATE = { "cache-control": "no-store" };

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const claims = await currentClaims();
  if (!claims) return NextResponse.json({ code: "no_session" }, { status: 401, headers: PRIVATE });
  if (!UUID.test(id)) return NextResponse.json({ code: "proposal_not_found" }, { status: 404, headers: PRIVATE });
  const { viewer, proposal } = await readTaskProposal(claims, id);
  if (!viewer.ok) return NextResponse.json({ code: viewer.code }, { status: 403, headers: PRIVATE });
  if (!proposal) return NextResponse.json({ code: "proposal_not_found" }, { status: 404, headers: PRIVATE });
  return NextResponse.json(proposal, { headers: PRIVATE });
}
