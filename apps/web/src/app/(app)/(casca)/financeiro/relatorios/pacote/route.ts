// What the accountant's package of a month carries (FI-074), for the island that writes the workbook in the person's
// browser: `mes` the month ("2026-11"). The person's session reads under the books' rules (who reads the books, at
// aal2, never in a visit); nothing of anybody is in the address but the month. Never cached, never referred.
import { NextResponse } from "next/server";
import { readMonthPackage } from "../../../../../../domains/financeiro/index.ts";
import { currentClaims } from "../../../../../../infra/session.ts";

export const dynamic = "force-dynamic";

const PRIVATE = { "cache-control": "no-store", "referrer-policy": "no-referrer" };
const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/u;

export async function GET(request: Request) {
  const claims = await currentClaims();
  if (!claims) return NextResponse.json({ code: "no_session" }, { status: 401, headers: PRIVATE });
  const month = new URL(request.url).searchParams.get("mes") ?? "";
  if (!MONTH.test(month)) return NextResponse.json({ code: "invalid" }, { status: 400, headers: PRIVATE });
  const read = await readMonthPackage(claims, `${month}-01`).catch(() => null);
  if (!read) return NextResponse.json({ code: "failed" }, { status: 503, headers: PRIVATE });
  if (!read.viewer.ok || read.raw === null) {
    return NextResponse.json({ code: "not_allowed" }, { status: 403, headers: PRIVATE });
  }
  return NextResponse.json(read.raw, { headers: PRIVATE });
}
