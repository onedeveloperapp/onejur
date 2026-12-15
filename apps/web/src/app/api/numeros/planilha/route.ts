// The spreadsheet of the firm's numbers (parity TR-051): one line per group of the dimension asked, over the period,
// with "Só o que uma pessoa conferiu" and the test cases as the page says them, counted by the same rules the page
// runs. The person's session reads under the firm's rules; never cached.
import { NextResponse } from "next/server";
import {
  gestaoSay as say,
  gestaoWords as t,
  groupStats,
  isDimension,
  numbersSheet,
  readNumbers,
  withinPeriod,
} from "../../../../domains/gestao/index.ts";
import { currentClaims } from "../../../../infra/session.ts";

export const dynamic = "force-dynamic";

const PRIVATE = { "cache-control": "no-store", "referrer-policy": "no-referrer" };
const DAY = /^\d{4}-\d{2}-\d{2}$/u;

export async function GET(request: Request) {
  const claims = await currentClaims();
  if (!claims) return NextResponse.json({ code: "no_session" }, { status: 401, headers: PRIVATE });
  const params = new URL(request.url).searchParams;
  const tests = params.get("testes") === "1";
  const read = await readNumbers(claims, { tests }).catch(() => null);
  if (!read) return NextResponse.json({ code: "failed" }, { status: 500, headers: PRIVATE });
  if (!read.viewer.ok || !read.numbers)
    return NextResponse.json({ code: "not_allowed" }, { status: 403, headers: PRIVATE });
  const asked = params.get("por");
  const dimension = isDimension(asked) ? asked : "court";
  const from = DAY.test(params.get("de") ?? "") ? params.get("de") : null;
  const to = DAY.test(params.get("ate") ?? "") ? params.get("ate") : null;
  const rows = withinPeriod(read.numbers.rows, from, to);
  const areas = new Map(rows.flatMap((row) => (row.areaId && row.area ? [[row.areaId, row.area] as const] : [])));
  const label = (key: string) => {
    if (key === "") return t("num.not_recorded");
    if (dimension === "area") return areas.get(key) ?? t("num.not_recorded");
    if (dimension === "kind" && (key === "juizado" || key === "comum")) return say(`num.kind.${key}`);
    return key;
  };
  const header = [
    say(`num.dim.${dimension}`),
    t("num.sheet.lawsuits"),
    t("num.sheet.judged"),
    t("num.sheet.won"),
    t("num.sheet.partial"),
    t("num.sheet.lost"),
    t("num.sheet.settled"),
    t("num.sheet.success"),
    t("num.sheet.value"),
    t("num.sheet.to_judgment"),
    t("num.sheet.settlement"),
    t("num.sheet.own_time"),
    t("num.sheet.to_money"),
  ];
  const sheet = numbersSheet(groupStats(rows, dimension, params.get("conferidos") === "1"), label, header);
  return new NextResponse(`\uFEFF${sheet}`, {
    headers: {
      ...PRIVATE,
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": 'attachment; filename="numeros-do-escritorio.csv"',
    },
  });
}
