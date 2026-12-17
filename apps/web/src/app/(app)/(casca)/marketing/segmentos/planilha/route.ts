// A segment's spreadsheet (parity MK-031), asked by the export panel with the segment and the columns in the body,
// never in the address. One command checks who may, the term, the day's limit and the most a file holds, and puts how
// many people and which columns on the record before any row is read; the server writes the workbook: the people, then
// a sheet that says what the file is, when it was made and that it holds personal data, so a copy passed on still says
// it. A body that is not JSON is refused, so another site's form never asks for one. Never cached; the file's name
// carries the segment's name and the day.
import { writeWorkbook, XLSX_TYPE } from "@onejur/documents/xlsx-write";
import { NextResponse } from "next/server";
import {
  chosenColumns,
  exportSegment,
  marketingHas,
  marketingWords as t,
  segmentCells,
  segmentFileName,
} from "../../../../../../domains/marketing/index.ts";
import { currentClaims } from "../../../../../../infra/session.ts";

export const dynamic = "force-dynamic";

const PRIVATE = { "cache-control": "no-store", "referrer-policy": "no-referrer" };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/u;

const DAY = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" });
const SHOWN_DAY = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "short" });
const HOUR = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit" });

/** The words of a key built from data, or nothing when the catalog has none. */
const say = (key: string) => (marketingHas(key) ? t(key) : "");

export async function POST(request: Request) {
  const claims = await currentClaims();
  if (!claims) return NextResponse.json({ code: "no_session" }, { status: 401, headers: PRIVATE });
  if (!(request.headers.get("content-type") ?? "").startsWith("application/json")) {
    return NextResponse.json({ code: "invalid" }, { status: 415, headers: PRIVATE });
  }
  const body = (await request.json().catch(() => null)) as { segment?: unknown; columns?: unknown } | null;
  const segment = typeof body?.segment === "string" && UUID.test(body.segment) ? body.segment : null;
  const asked = Array.isArray(body?.columns)
    ? body.columns.filter((one): one is string => typeof one === "string")
    : [];
  const columns = chosenColumns(asked);
  if (!segment || columns.length === 0 || columns.length !== asked.length) {
    return NextResponse.json({ code: "columns_invalid" }, { status: 400, headers: PRIVATE });
  }

  const answer = await exportSegment(claims, { segment, columns });
  if (!answer.ok) {
    const status = answer.code === "failed" ? 503 : answer.code === "daily_limit" ? 429 : 403;
    return NextResponse.json({ code: answer.code }, { status, headers: PRIVATE });
  }
  const read = answer.read;
  const now = new Date();
  // The sheet that says what the file is opens first: a copy passed on says it holds personal data before any name.
  const bytes = writeWorkbook([
    {
      sheet: t("file.about"),
      plain: true,
      columns: [{ title: t("file.about_title"), width: 100 }],
      rows: [
        [t("file.segment", { name: read.name })],
        [t("file.count", { count: read.count.toLocaleString("pt-BR") })],
        [t("file.made", { day: SHOWN_DAY.format(now), hour: HOUR.format(now) })],
        [t("file.personal")],
        [t("file.always_out")],
      ],
    },
    {
      sheet: t("file.people"),
      columns: read.columns.map((column) => ({
        title: say(`col.${column}`) || column,
        kind: column === "idade" ? ("number" as const) : ("text" as const),
      })),
      rows: segmentCells(read.columns, read.rows, say),
    },
  ]);
  return new NextResponse(Buffer.from(bytes), {
    headers: {
      ...PRIVATE,
      "content-type": XLSX_TYPE,
      "content-disposition": `attachment; filename="${segmentFileName(read.name, DAY.format(now))}"`,
      "x-pessoas": String(read.count),
      "x-restantes": String(read.left),
    },
  });
}
