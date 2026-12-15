import { strToU8, zipSync } from "fflate";

/**
 * A workbook of Excel (.xlsx) written where the person is, their browser (parity TR-057: the whole portfolio taken by
 * who decides for the firm): the project's own writer, with no component of a paid licence. One sheet or several, in
 * their order; the first line of each the titles, in bold and frozen, with Excel's filter on them (but on a sheet that
 * only says something); a text as a text, never read as a formula whatever it starts with; a number as a number; a day
 * and a moment as Excel's own dates, so a column sorts and filters as what it is. Pure: the same sheets give the same
 * bytes. `@onejur/import/xlsx` reads back what this writes.
 */

export const XLSX_TYPE = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

/** What a column holds: a text, a number, a day ("YYYY-MM-DD") or a moment ("YYYY-MM-DD HH:MM", on its own clock). */
export type XlsxKind = "text" | "number" | "date" | "moment";

export interface XlsxColumn {
  title: string;
  kind?: XlsxKind;
  /** In characters. */
  width?: number;
}

/** A cell's value; null is an empty cell. */
export type XlsxCell = string | number | null;

/** One sheet: its name, its columns (the first line) and its rows. */
export interface XlsxSheet {
  sheet: string;
  columns: XlsxColumn[];
  rows: XlsxCell[][];
  /** A sheet that only says something (what the file is) takes no filter on its first line. */
  plain?: boolean;
}

/** The styles of styles.xml, by their place in cellXfs. */
const STYLE = { plain: 0, title: 1, date: 2, moment: 3 } as const;

/** Excel counts days from 30 December 1899. */
const DAY_MS = 86_400_000;
const EPOCH = Date.UTC(1899, 11, 30);
/** Every part is dated the same: the same sheets are the same file. */
const PACKAGE_DATE = "2026-01-01T00:00:00";
/** The most characters Excel keeps in a cell. */
const CELL_MAX = 32_767;

/** What XML 1.0 does not take, even escaped (a control character a court's or a client's text may carry). */
// eslint-disable-next-line no-control-regex -- the control characters are what this removes.
const NOT_XML = /[\u0000-\u0008\u000B\u000C\u000E-\u001F￾￿]/gu;
// eslint-disable-next-line no-control-regex -- the control characters are what this looks for.
const NEEDS_ESCAPE = /[&<>"\u0000-\u0008\u000B\u000C\u000E-\u001F￾￿]/u;

function escapeXml(text: string): string {
  if (!NEEDS_ESCAPE.test(text)) return text;
  return text
    .replace(NOT_XML, "")
    .replace(/&/gu, "&amp;")
    .replace(/</gu, "&lt;")
    .replace(/>/gu, "&gt;")
    .replace(/"/gu, "&quot;");
}

/** The letters of a column, from zero: A, B, ... Z, AA. */
export function columnName(index: number): string {
  let name = "";
  for (let at = index + 1; at > 0; at = Math.floor((at - 1) / 26)) {
    name = String.fromCharCode(65 + ((at - 1) % 26)) + name;
  }
  return name;
}

/** A day or a moment as Excel's count of days; null when it is not one (a day the calendar does not have included). */
export function excelSerial(value: string): number | null {
  const parts = /^(\d{4})-(\d{2})-(\d{2})(?: (\d{2}):(\d{2}))?$/u.exec(value);
  if (!parts) return null;
  const [, year, month, day, hour, minute] = parts;
  const at = Date.UTC(Number(year), Number(month) - 1, Number(day), Number(hour ?? 0), Number(minute ?? 0));
  const whole = new Date(at);
  if (whole.getUTCMonth() !== Number(month) - 1 || whole.getUTCDate() !== Number(day)) return null;
  if (Number(hour ?? 0) > 23 || Number(minute ?? 0) > 59) return null;
  return (at - EPOCH) / DAY_MS;
}

/** A sheet's name as Excel takes it: at most 31 characters, none of the few it refuses. */
export function sheetName(name: string): string {
  const clean = name
    .replace(/[[\]:*?/\\]/gu, " ")
    .replace(/\s+/gu, " ")
    .trim()
    .slice(0, 31)
    .trim();
  return clean || "Planilha";
}

/** Names Excel takes for every sheet of a workbook: it refuses two alike, whatever their case. */
function sheetNames(sheets: readonly XlsxSheet[]): string[] {
  const taken = new Set<string>();
  return sheets.map((item) => {
    const name = sheetName(item.sheet);
    let unique = name;
    for (let turn = 2; taken.has(unique.toLowerCase()); turn += 1) {
      unique = `${name.slice(0, 31 - String(turn).length - 1).trim()} ${turn}`;
    }
    taken.add(unique.toLowerCase());
    return unique;
  });
}

function textCell(ref: string, text: string, style: number = STYLE.plain): string {
  const kept = text.length > CELL_MAX ? text.slice(0, CELL_MAX) : text;
  return `<c r="${ref}"${style ? ` s="${style}"` : ""} t="inlineStr"><is><t xml:space="preserve">${escapeXml(kept)}</t></is></c>`;
}

function cellXml(ref: string, value: XlsxCell, kind: XlsxKind): string {
  if (value === null || value === "") return "";
  if (kind === "number" && typeof value === "number" && Number.isFinite(value)) {
    return `<c r="${ref}"><v>${value}</v></c>`;
  }
  if ((kind === "date" || kind === "moment") && typeof value === "string") {
    const serial = excelSerial(value);
    if (serial !== null) return `<c r="${ref}" s="${kind === "date" ? STYLE.date : STYLE.moment}"><v>${serial}</v></c>`;
  }
  return textCell(ref, String(value));
}

const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const MAIN_NS = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
const REL_NS = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const PACKAGE_REL_NS = "http://schemas.openxmlformats.org/package/2006/relationships";

const STYLES =
  `${HEAD}<styleSheet xmlns="${MAIN_NS}"><numFmts count="2"><numFmt numFmtId="164" formatCode="dd/mm/yyyy"/>` +
  '<numFmt numFmtId="165" formatCode="dd/mm/yyyy hh:mm"/></numFmts><fonts count="2"><font><sz val="11"/>' +
  '<name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill>' +
  '<patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1">' +
  '<border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" ' +
  'fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="4"><xf numFmtId="0" fontId="0" fillId="0" ' +
  'borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/>' +
  '<xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="165" ' +
  'fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs><cellStyles count="1">' +
  '<cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';

function contentTypes(count: number): string {
  const sheets = Array.from(
    { length: count },
    (_, at) =>
      `<Override PartName="/xl/worksheets/sheet${at + 1}.xml" ` +
      'ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>',
  ).join("");
  return (
    `${HEAD}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">` +
    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
    '<Default Extension="xml" ContentType="application/xml"/>' +
    '<Override PartName="/xl/workbook.xml" ' +
    'ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
    sheets +
    '<Override PartName="/xl/styles.xml" ' +
    'ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>'
  );
}

const ROOT_RELS =
  `${HEAD}<Relationships xmlns="${PACKAGE_REL_NS}"><Relationship Id="rId1" ` +
  `Type="${REL_NS}/officeDocument" Target="xl/workbook.xml"/></Relationships>`;

function workbookRels(count: number): string {
  const sheets = Array.from(
    { length: count },
    (_, at) => `<Relationship Id="rId${at + 1}" Type="${REL_NS}/worksheet" Target="worksheets/sheet${at + 1}.xml"/>`,
  ).join("");
  return (
    `${HEAD}<Relationships xmlns="${PACKAGE_REL_NS}">${sheets}` +
    `<Relationship Id="rId${count + 1}" Type="${REL_NS}/styles" Target="styles.xml"/></Relationships>`
  );
}

/** The XML of one sheet; a hundred thousand lines of a dozen cells each work out each column's letters once. */
function sheetXml({ columns, rows, plain }: XlsxSheet): string {
  const letters = columns.map((_, at) => columnName(at));
  const kinds = columns.map((column) => column.kind ?? "text");
  const last = columnName(Math.max(columns.length - 1, 0));
  const lines: string[] = [
    `<row r="1">${columns.map((column, at) => textCell(`${letters[at]}1`, column.title, STYLE.title)).join("")}</row>`,
  ];
  rows.forEach((row, index) => {
    const line = index + 2;
    let cells = "";
    for (let at = 0; at < letters.length; at += 1) {
      cells += cellXml(`${letters[at]}${line}`, row[at] ?? null, kinds[at] ?? "text");
    }
    lines.push(`<row r="${line}">${cells}</row>`);
  });
  const widths = columns
    .map((column, at) => `<col min="${at + 1}" max="${at + 1}" width="${column.width ?? 16}" customWidth="1"/>`)
    .join("");
  return (
    `${HEAD}<worksheet xmlns="${MAIN_NS}"><sheetViews><sheetView workbookViewId="0">` +
    '<pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>' +
    `<sheetFormatPr defaultRowHeight="15"/>${widths ? `<cols>${widths}</cols>` : ""}` +
    `<sheetData>${lines.join("")}</sheetData>` +
    `${plain || columns.length === 0 ? "" : `<autoFilter ref="A1:${last}${rows.length + 1}"/>`}</worksheet>`
  );
}

/** The bytes of a workbook of several sheets, in their order: the first is what opens. */
export function writeWorkbook(sheets: readonly XlsxSheet[]): Uint8Array {
  const names = sheetNames(sheets);
  const workbook =
    `${HEAD}<workbook xmlns="${MAIN_NS}" xmlns:r="${REL_NS}"><sheets>` +
    names.map((name, at) => `<sheet name="${escapeXml(name)}" sheetId="${at + 1}" r:id="rId${at + 1}"/>`).join("") +
    "</sheets></workbook>";
  const files: Record<string, Uint8Array> = {
    "[Content_Types].xml": strToU8(contentTypes(sheets.length)),
    "_rels/.rels": strToU8(ROOT_RELS),
    "xl/workbook.xml": strToU8(workbook),
    "xl/_rels/workbook.xml.rels": strToU8(workbookRels(sheets.length)),
    "xl/styles.xml": strToU8(STYLES),
  };
  sheets.forEach((item, at) => {
    files[`xl/worksheets/sheet${at + 1}.xml`] = strToU8(sheetXml(item));
  });
  return zipSync(files, { level: 6, mtime: PACKAGE_DATE });
}
