// A page of one sheet of the whole portfolio (parity TR-057, TB-060; docs/PLANO.md 4.3: a read is never a server action),
// asked by the browser that writes the workbook: `exportacao` the id the beginning answered, `folha` the sheet, `de`
// the first row. The person's session reads under the database's rules (who began it, that they still decide for the
// firm, within its time, at aal2); nothing of anybody is in the address but the sheet. Never cached, never referred.
import { NextResponse } from "next/server";
import { isPortfolioSheet, readPortfolioPage } from "../../../domains/trabalho/index.ts";
import { refusalCode } from "../../../infra/action.ts";
import { currentClaims } from "../../../infra/session.ts";

export const dynamic = "force-dynamic";

const PRIVATE = { "cache-control": "no-store", "referrer-policy": "no-referrer" };
const EXPORT = /^\d{1,18}$/u;
const OFFSET = /^\d{1,7}$/u;

export async function GET(request: Request) {
  const claims = await currentClaims();
  if (!claims) return NextResponse.json({ code: "no_session" }, { status: 401, headers: PRIVATE });
  const url = new URL(request.url);
  const exportId = url.searchParams.get("exportacao") ?? "";
  const sheet = url.searchParams.get("folha");
  const offset = url.searchParams.get("de") ?? "0";
  if (!EXPORT.test(exportId) || !isPortfolioSheet(sheet) || !OFFSET.test(offset)) {
    return NextResponse.json({ code: "invalid" }, { status: 400, headers: PRIVATE });
  }
  const answer = await readPortfolioPage(claims, exportId, sheet, Number(offset)).catch((error: unknown) => ({
    viewer: null,
    page: null,
    code: refusalCode(error),
  }));
  if ("code" in answer) {
    const status = answer.code === "failed" ? 503 : 403;
    return NextResponse.json({ code: answer.code }, { status, headers: PRIVATE });
  }
  if (!answer.viewer.ok) return NextResponse.json({ code: answer.viewer.code }, { status: 403, headers: PRIVATE });
  if (!answer.page) return NextResponse.json({ code: "failed" }, { status: 503, headers: PRIVATE });
  return NextResponse.json(answer.page, { headers: PRIVATE });
}
