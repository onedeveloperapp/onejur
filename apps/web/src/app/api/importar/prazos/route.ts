// What each line of a spreadsheet of the previous system's open deadlines would come to (parity TB-044; docs/PLANO.md
// 4.3): the import's screen asks before anything is written. The lines go in the body, never in the address; the
// person's session reads what the firm has under its rules, and the import's rule decides each line. Never cached.
import { NextResponse } from "next/server";
import { previewDeadlineImport } from "../../../../domains/casos/index.ts";
import { refusalCode } from "../../../../infra/action.ts";
import { currentClaims } from "../../../../infra/session.ts";

export const dynamic = "force-dynamic";

const PRIVATE = { "cache-control": "no-store" };

export async function POST(request: Request) {
  if (!(request.headers.get("content-type") ?? "").includes("application/json")) {
    return NextResponse.json({ code: "invalid" }, { status: 415, headers: PRIVATE });
  }
  const claims = await currentClaims();
  if (!claims) return NextResponse.json({ code: "no_session" }, { status: 401, headers: PRIVATE });
  const body = (await request.json().catch(() => null)) as { lines?: unknown } | null;
  const answer = await previewDeadlineImport(claims, body?.lines).catch((error: unknown) => ({
    viewer: null,
    preview: { ok: false as const, code: refusalCode(error) },
  }));
  if (answer.preview.ok) return NextResponse.json(answer.preview, { headers: PRIVATE });
  const status = answer.preview.code === "invalid" ? 400 : answer.preview.code === "failed" ? 500 : 403;
  return NextResponse.json({ code: answer.preview.code }, { status, headers: PRIVATE });
}
