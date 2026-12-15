// The entries of a view as a file (FI-012), written by the server from the whole view within the day's limit: Excel or
// PDF, asked by the island of the entries' page with what the page shows (the view, and the search it holds in its own
// cookie), in the body, never in the address. One command reads the rows and puts the format and how many on the
// record, never what was searched. A body that is not JSON is refused, so another site's form never asks for one.
// Never cached; the file's name carries the day alone.
import { writeTablePdf } from "@onejur/documents/table-pdf";
import { writeWorkbook, XLSX_TYPE } from "@onejur/documents/xlsx-write";
import { NextResponse } from "next/server";
import {
  ENTRY_VIEWS,
  entriesSheet,
  entriesTable,
  EXPORT_FORMATS,
  exportEntries,
  exportWords,
  type ExportFormat,
} from "../../../../../../domains/financeiro/index.ts";
import { currentClaims } from "../../../../../../infra/session.ts";

export const dynamic = "force-dynamic";

const PRIVATE = { "cache-control": "no-store", "referrer-policy": "no-referrer" };

/** Today in Brasília, as YYYY-MM-DD. */
const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());

const fill = (template: string, values: Record<string, string | number>) =>
  template.replace(/\{([a-zA-Z]+)\}/gu, (_match, name: string) => String(values[name] ?? ""));

export async function POST(request: Request) {
  const claims = await currentClaims();
  if (!claims) return NextResponse.json({ code: "no_session" }, { status: 401, headers: PRIVATE });
  if (!(request.headers.get("content-type") ?? "").startsWith("application/json")) {
    return NextResponse.json({ code: "invalid" }, { status: 415, headers: PRIVATE });
  }
  const body = (await request.json().catch(() => null)) as { view?: unknown; query?: unknown; format?: unknown } | null;
  const view =
    typeof body?.view === "string" && (ENTRY_VIEWS as readonly string[]).includes(body.view) ? body.view : null;
  const format = (EXPORT_FORMATS as readonly unknown[]).includes(body?.format) ? (body?.format as ExportFormat) : null;
  const query = typeof body?.query === "string" ? body.query.trim().slice(0, 80) || null : null;
  if (!view || !format) return NextResponse.json({ code: "invalid" }, { status: 400, headers: PRIVATE });

  const answer = await exportEntries(claims, { view, query, format });
  if (!answer.ok) {
    const status = answer.code === "failed" ? 503 : answer.code === "daily_limit" ? 429 : 403;
    return NextResponse.json({ code: answer.code }, { status, headers: PRIVATE });
  }
  const words = exportWords();
  const day = today();
  if (format === "xlsx") {
    const bytes = writeWorkbook([entriesSheet(answer.rows, words)]);
    return new NextResponse(Buffer.from(bytes), {
      headers: {
        ...PRIVATE,
        "content-type": XLSX_TYPE,
        "content-disposition": `attachment; filename="lancamentos-${day}.xlsx"`,
      },
    });
  }
  const table = entriesTable(answer.rows, words);
  const bytes = await writeTablePdf({
    title: words.title,
    facts: [words.managerial, fill(words.countLine, { count: answer.rows.length })],
    columns: table.columns,
    rows: table.rows,
    producer: "OneJur",
    madeAt: new Date(),
  });
  return new NextResponse(Buffer.from(bytes), {
    headers: {
      ...PRIVATE,
      "content-type": "application/pdf",
      "content-disposition": `attachment; filename="lancamentos-${day}.pdf"`,
    },
  });
}
