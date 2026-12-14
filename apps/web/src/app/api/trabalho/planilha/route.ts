// The spreadsheet of what OneJur did in the last 12 months (parity TR-049): a line per kind with its minutes and the
// acts of each month, as the page counts them. The person's session reads under the firm's rules; never cached.
import { NextResponse } from "next/server";
import {
  readWorkPage,
  trabalhoHas,
  trabalhoWords as t,
  workSheet,
  type TrabalhoKey,
} from "../../../../domains/trabalho/index.ts";
import { currentClaims } from "../../../../infra/session.ts";

export const dynamic = "force-dynamic";

const PRIVATE = { "cache-control": "no-store", "referrer-policy": "no-referrer" };

export async function GET() {
  const claims = await currentClaims();
  if (!claims) return NextResponse.json({ code: "no_session" }, { status: 401, headers: PRIVATE });
  const read = await readWorkPage(claims).catch(() => null);
  if (!read) return NextResponse.json({ code: "failed" }, { status: 500, headers: PRIVATE });
  if (!read.viewer.ok || !read.page)
    return NextResponse.json({ code: "not_allowed" }, { status: 403, headers: PRIVATE });
  const label = (kind: string) => {
    const key = `work.kind.${kind}`;
    return trabalhoHas(key) ? t(key as TrabalhoKey) : kind;
  };
  const sheet = workSheet(read.page, label, [t("work.sheet_kind"), t("work.sheet_minutes")]);
  return new NextResponse(`\uFEFF${sheet}`, {
    headers: {
      ...PRIVATE,
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": 'attachment; filename="trabalho-do-onejur.csv"',
    },
  });
}
