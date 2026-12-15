// A bank statement read in the person's browser (FI-014 to FI-016): an OFX (the format every bank exports, and the one
// the screen recommends), a CSV or an Excel workbook read by the portfolio's own reader, never uploaded: only its lines
// go to the books, with the file's SHA-256 so the same file twice adds nothing. OFX 1 files are often written in
// Windows-1252 (their header says CHARSET:1252, not always rightly), OFX 2 in UTF-8: the bytes say which, UTF-8 first.
// A PDF is the one file that is sent, for OneJur to read it: here only its hash is taken. Browser-only; carried from the
// old ONE, with the line's keys of the rule (lineKeys).
import { readSpreadsheet } from "@onejur/import/read";
import { lineKeys, readOfx, type OfxLine } from "@onejur/rules/conciliacao";
import { statementFromTable, statementHeaderScore } from "./extrato-tabela.ts";

export type StatementFormat = "ofx" | "csv" | "xlsx" | "pdf";

/** What the screen sends of a statement: its days, the bank's balance when it says one, and its lines. */
export interface ReadStatement {
  startsOn: string | null;
  endsOn: string | null;
  balance: { cents: number; on: string } | null;
  lines: OfxLine[];
}

export type StatementFileProblem =
  "not_ofx" | "no_lines" | "too_large" | "unreadable" | "columns_unknown" | "spreadsheet";

export type StatementFile =
  | { ok: true; format: Exclude<StatementFormat, "pdf">; statement: ReadStatement; sha256: string; fileName: string }
  | { ok: true; format: "pdf"; sha256: string; fileName: string; bytes: number }
  | { ok: false; code: StatementFileProblem };

/** The largest statement read in the browser: a year of a busy account is far smaller. */
export const MAX_STATEMENT_BYTES = 5 * 1024 * 1024;
/** The largest PDF sent for OneJur to read (the purpose books_statement's own limit). */
export const MAX_STATEMENT_PDF_BYTES = 10 * 1024 * 1024;

/** The file's text: UTF-8 first, whatever the header says; a file whose bytes are no UTF-8 is Windows-1252. */
export function decodeStatement(bytes: Uint8Array): string {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("windows-1252").decode(bytes);
  }
}

export async function sha256(bytes: Uint8Array): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", bytes as Uint8Array<ArrayBuffer>);
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

/** An OFX, by what its first bytes say: its header, or its first tag. */
function looksOfx(bytes: Uint8Array): boolean {
  const head = new TextDecoder("latin1").decode(bytes.subarray(0, 2048)).toUpperCase();
  return head.includes("OFXHEADER") || head.includes("<OFX>") || head.includes("<?OFX");
}

const looksPdf = (bytes: Uint8Array): boolean =>
  bytes.length >= 4 && bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46;

/** Reads the bytes of a file the person chose. */
export async function readStatementBytes(bytes: Uint8Array, name: string): Promise<StatementFile> {
  const fileName = name.slice(0, 200) || "extrato";
  if (looksPdf(bytes)) {
    if (bytes.length > MAX_STATEMENT_PDF_BYTES) return { ok: false, code: "too_large" };
    return { ok: true, format: "pdf", sha256: await sha256(bytes), fileName, bytes: bytes.length };
  }
  if (bytes.length > MAX_STATEMENT_BYTES) return { ok: false, code: "too_large" };
  if (looksOfx(bytes)) {
    const read = readOfx(decodeStatement(bytes));
    if (!read.ok) return { ok: false, code: read.code };
    const { startsOn, endsOn, balance, lines } = read.statement;
    return {
      ok: true,
      format: "ofx",
      statement: { startsOn, endsOn, balance, lines },
      sha256: await sha256(bytes),
      fileName,
    };
  }
  const table = readSpreadsheet(bytes, { headerScore: statementHeaderScore });
  if (!table.ok) {
    if (table.code === "no_rows" || table.code === "empty") return { ok: false, code: "no_lines" };
    return { ok: false, code: "spreadsheet" };
  }
  const read = statementFromTable(table.table);
  if (!read.ok) return { ok: false, code: read.code };
  return { ok: true, format: table.table.format, statement: read.statement, sha256: await sha256(bytes), fileName };
}

/** Reads a file the person chose: its bytes, then what they are. */
export async function readStatementFile(file: File): Promise<StatementFile> {
  if (file.size > MAX_STATEMENT_PDF_BYTES) return { ok: false, code: "too_large" };
  let bytes: Uint8Array;
  try {
    bytes = new Uint8Array(await file.arrayBuffer());
  } catch {
    return { ok: false, code: "unreadable" };
  }
  return readStatementBytes(bytes, file.name);
}

/** A line as api.fin_statement_lines_add takes it, with its two keys. */
export interface LinePayload {
  posted_on: string;
  cents: number;
  memo: string;
  bank_id: string | null;
  base: string;
  key: string;
}

/** The lines of a statement as pages for the books, `size` at a time (finance_lines.lines_per_call). */
export function linePages(lines: readonly OfxLine[], size = 500): LinePayload[][] {
  const keys = lineKeys(lines);
  const payload = lines.map((line, index) => ({
    posted_on: line.postedOn,
    cents: line.cents,
    memo: line.memo,
    bank_id: line.bankId,
    base: keys[index]?.base ?? "",
    key: keys[index]?.key ?? "",
  }));
  const pages: LinePayload[][] = [];
  for (let at = 0; at < payload.length; at += size) pages.push(payload.slice(at, at + size));
  return pages;
}
