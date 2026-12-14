// The stand-in court's pages, served by the app outside production (docs/PLANO.md F6, pronto 3): where the lawyer's
// extension, in development, files a batch in place of a real court, as OneJur's browser files at the same stand-in
// (domains/tribunais/robot/stand-in-court.ts). Production answers nothing here.
import { NextResponse } from "next/server";
import { standInCourtAnswer } from "../../../domains/tribunais/index.ts";

export const dynamic = "force-dynamic";

const BASE = "/tribunal-substituto";

async function answer(request: Request) {
  const body = request.method === "POST" ? await request.text().catch(() => "") : null;
  const result = standInCourtAnswer(request.method, new URL(request.url), body, BASE);
  if (!result) return new NextResponse(null, { status: 404 });
  if ("redirect" in result) return NextResponse.redirect(new URL(result.redirect, request.url), { status: 303 });
  return new NextResponse(result.html, {
    status: result.status,
    headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" },
  });
}

export const GET = answer;
export const POST = answer;
