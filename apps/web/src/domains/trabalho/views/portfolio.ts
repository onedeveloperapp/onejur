// "Levar a carteira inteira" (parity TR-057, TB-060; docs/PLANO.md F9 and 4.3): everything of the firm in one Excel
// workbook, for who decides for it, written in their browser from the pages the database answers. Pure, and safe for
// the browser: what the database answered (api.portfolio_begin, api.portfolio_page), each row as a line of its sheet in
// the words the server gave (PortfolioWords: no catalog travels to the island), and the sheets of the file, what it is
// first. The file holds every client's personal data, and only the person's browser ever writes it.
import type { XlsxCell, XlsxKind, XlsxSheet } from "@onejur/documents/xlsx-write";
import { formatCep, formatCpf, formatOab, formatPhoneBr } from "@onejur/fields";
import { formatCnj } from "@onejur/rules/cnj";

/**
 * The sheets of the file, in the order they are read and written, after "Sobre este arquivo": the books' two
 * (lançamentos and contas, FI-076, read by the books through private.finance_portfolio_rows) at the end. A module's
 * own (PX-104a, only for a firm that has the module) join with F13, each with its case in api.portfolio_page and
 * private.portfolio_counts.
 */
export const PORTFOLIO_SHEETS = [
  "clientes",
  "casos",
  "processos",
  "prazos",
  "audiencias",
  "documentos",
  "lancamentos",
  "contas",
] as const;
export type PortfolioSheet = (typeof PORTFOLIO_SHEETS)[number];

export const isPortfolioSheet = (value: unknown): value is PortfolioSheet =>
  (PORTFOLIO_SHEETS as readonly unknown[]).includes(value);

/** How many rows each sheet holds. */
export type PortfolioCounts = Record<PortfolioSheet, number>;

/** Why a portfolio did not begin, by the database's code: a refusal the screen says, or a failure to try again. */
export type PortfolioRefusal =
  | "not_allowed"
  | "in_visit"
  | "factor_due"
  | "factor_missing"
  | "no_session"
  | "daily_limit"
  | "too_many"
  | "empty"
  | "failed";

const REFUSALS: readonly PortfolioRefusal[] = [
  "not_allowed",
  "in_visit",
  "factor_due",
  "factor_missing",
  "no_session",
  "daily_limit",
  "too_many",
  "empty",
];

/** Trying again helps only after a failure: a limit, a right or a firm with nothing answers the same next time. */
export const refusalRetries = (code: PortfolioRefusal): boolean => code === "failed";

export type PortfolioBegun =
  | { ok: true; export: string; counts: PortfolioCounts; left: number }
  | { ok: false; code: PortfolioRefusal; limit?: number; sheet?: PortfolioSheet };

const whole = (value: unknown): number | null =>
  typeof value === "number" && Number.isInteger(value) && value >= 0 ? value : null;

/** What a refusal's code is in the screen's words; anything unknown is a failure. */
export const portfolioRefusalOf = (code: unknown): PortfolioRefusal =>
  REFUSALS.includes(code as PortfolioRefusal) ? (code as PortfolioRefusal) : "failed";

/** What api.portfolio_begin answered; anything else is a failure, never a portfolio. */
export function portfolioBegunOf(raw: unknown): PortfolioBegun {
  const value = (typeof raw === "object" && raw !== null ? raw : {}) as Record<string, unknown>;
  const counted = (typeof value.counts === "object" && value.counts !== null ? value.counts : null) as Record<
    string,
    unknown
  > | null;
  // The export is the id of its event on the record: a whole number, which the pages are asked by.
  const exported =
    whole(value.export) !== null
      ? String(value.export)
      : typeof value.export === "string" && /^\d{1,18}$/u.test(value.export)
        ? value.export
        : null;
  if (value.ok === true && exported !== null && counted && PORTFOLIO_SHEETS.every((s) => whole(counted[s]) !== null)) {
    return {
      ok: true,
      export: exported,
      counts: Object.fromEntries(PORTFOLIO_SHEETS.map((s) => [s, whole(counted[s])])) as PortfolioCounts,
      left: whole(value.left) ?? 0,
    };
  }
  const limit = whole(value.limit);
  return {
    ok: false,
    code: value.ok === false ? portfolioRefusalOf(value.code) : "failed",
    ...(limit === null ? {} : { limit }),
    ...(isPortfolioSheet(value.sheet) ? { sheet: value.sheet } : {}),
  };
}

/** A row of a sheet, as the database wrote it. */
export type PortfolioRow = Record<string, unknown>;

/** A page of a sheet; null when the answer is not one (a read that failed is never a sheet with nothing). */
export function portfolioPageOf(raw: unknown): { rows: PortfolioRow[]; more: boolean } | null {
  if (typeof raw !== "object" || raw === null) return null;
  const { rows, more } = raw as { rows?: unknown; more?: unknown };
  if (!Array.isArray(rows) || typeof more !== "boolean") return null;
  if (!rows.every((row) => typeof row === "object" && row !== null && !Array.isArray(row))) return null;
  return { rows: rows as PortfolioRow[], more };
}

// ---------- The words ----------

/** The value fields a sheet says in words, each with its values in the catalog (portfolio.value.<field>.<value>). */
export const PORTFOLIO_VALUE_FIELDS = [
  "stage",
  "origin",
  "kind",
  "lawsuit_status",
  "system",
  "counting",
  "deadline_status",
  "deadline_origin",
  "hearing_kind",
  "mode",
  "hearing_status",
  "result",
  "document",
  "document_state",
  "source",
  "entry_kind",
  "direction",
  "bill_status",
] as const;
export type PortfolioValueField = (typeof PORTFOLIO_VALUE_FIELDS)[number];

/** Every text the island and the file say, given by the server: the product's name in place, the {values} left. */
export interface PortfolioWords {
  title: string;
  hint: string;
  goesTitle: string;
  care: string;
  record: string;
  go: string;
  reading: string;
  writing: string;
  progressTitle: string;
  sheetWaits: string;
  /** {done} of {total}. */
  sheetReading: string;
  sheetRead: string;
  sheetFailed: string;
  /** With {sheet}. */
  failed: string;
  /** The file could not be written: what was read stays, and trying again writes it. */
  unwritten: string;
  again: string;
  expired: string;
  /** With {file}. */
  done: string;
  leftNone: string;
  leftOne: string;
  /** With {count}. */
  leftMany: string;
  rowsOne: string;
  /** With {count}. */
  rowsMany: string;
  /** The start of the file's name. */
  file: string;
  /** By the refusal's code; daily_limit_one and daily_limit_many with {count}, too_many with {sheet} and {count}. */
  refusals: Record<string, string>;
  sheets: Record<PortfolioSheet, { name: string; goes: string }>;
  about: {
    sheet: string;
    title: string;
    made: string;
    /** With {day} and {time}. */
    madeAt: string;
    care: string;
    careLine: string;
    files: string;
    filesLine: string;
    times: string;
    timesLine: string;
  };
  /** A column's title by its key (portfolio.col.<key>). */
  columns: Record<string, string>;
  values: Record<PortfolioValueField, Record<string, string>>;
  yes: string;
  /** With {city}. */
  zone: string;
  brasilia: string;
}

/** A text's {values} filled, in the browser as on the server; a value it lacks leaves nothing behind. */
export const fillIn = (text: string, values: Readonly<Record<string, string | number>>): string =>
  text.replace(/\{([a-z][a-zA-Z0-9]*)\}/gu, (_match, name: string) => String(values[name] ?? ""));

/** A count in Brazil's way, with the thousands apart: 300.000. */
export const countText = (count: number): string => count.toLocaleString("pt-BR");

/** "1 linha", "1.234 linhas". */
export const rowsText = (count: number, words: PortfolioWords): string =>
  count === 1 ? words.rowsOne : fillIn(words.rowsMany, { count: countText(count) });

/** What is left of the day's times, in words. */
export const leftText = (left: number, words: PortfolioWords): string =>
  left <= 0 ? words.leftNone : left === 1 ? words.leftOne : fillIn(words.leftMany, { count: left });

/** A refusal in the person's words, with its limit and sheet. */
export function refusalText(
  begun: { code: PortfolioRefusal; limit?: number; sheet?: PortfolioSheet },
  words: PortfolioWords,
): string {
  if (begun.code === "daily_limit") {
    const limit = begun.limit ?? 0;
    const text = limit === 1 ? words.refusals.daily_limit_one : words.refusals.daily_limit_many;
    return fillIn(text ?? words.refusals.failed ?? "", { count: limit });
  }
  const text = words.refusals[begun.code] ?? words.refusals.failed ?? "";
  return fillIn(text, {
    count: begun.limit === undefined ? "" : countText(begun.limit),
    sheet: begun.sheet ? words.sheets[begun.sheet].name : "",
  });
}

// ---------- The columns ----------

const text = (value: unknown): string | null => (typeof value === "string" && value.trim() !== "" ? value : null);
const number = (value: unknown): number | null =>
  typeof value === "number" && Number.isFinite(value)
    ? value
    : typeof value === "string" && /^-?\d+(?:\.\d+)?$/u.test(value)
      ? Number(value)
      : null;

const field = (name: string) => (row: PortfolioRow) => text(row[name]);
const numberOf = (name: string) => (row: PortfolioRow) => number(row[name]);
/** Reais from cents. */
const money = (name: string) => (row: PortfolioRow) => {
  const cents = number(row[name]);
  return cents === null ? null : cents / 100;
};
const yes = (name: string) => (row: PortfolioRow, words: PortfolioWords) => (row[name] === true ? words.yes : null);
/** A value in words, the value as it is when the catalog does not know it (a newer database's). */
const said = (name: string, of: PortfolioValueField) => (row: PortfolioRow, words: PortfolioWords) => {
  const value = text(row[name]);
  return value === null ? null : (words.values[of][value] ?? value);
};
/** A lawsuit's number as courts print it; what is not one stays as it came. */
const cnj = (row: PortfolioRow) => {
  const value = text(row.cnj);
  return value === null ? null : (formatCnj(value) ?? value);
};
/** Digits a mask writes; a value of another shape stays as it came. */
const masked = (name: string, digits: number, format: (value: string) => string) => (row: PortfolioRow) => {
  const value = text(row[name]);
  if (value === null) return null;
  return /^\d+$/u.test(value) && value.length === digits ? format(value) : value;
};
const phone = (row: PortfolioRow) => {
  const value = text(row.phone);
  if (value === null) return null;
  const local = value.length === 13 && value.startsWith("55") ? value.slice(2) : value;
  return /^\d{10,11}$/u.test(local) ? formatPhoneBr(local) : value;
};
/** The zone a hearing is said in: Brasília's, or the city its name carries. */
const zone = (row: PortfolioRow, words: PortfolioWords) => {
  const value = text(row.zone);
  if (value === null) return null;
  const city = value === "America/Sao_Paulo" ? words.brasilia : (value.split("/").pop() ?? value).replace(/_/gu, " ");
  return fillIn(words.zone, { city });
};
const forum = (row: PortfolioRow) => {
  const city = text(row.forum_city);
  const uf = text(row.forum_uf);
  return city && uf ? `${city}/${uf}` : (city ?? uf);
};
const lawyers = (row: PortfolioRow) => {
  if (!Array.isArray(row.lawyers) || row.lawyers.length === 0) return null;
  return (row.lawyers as Record<string, unknown>[])
    .map((lawyer) => {
      const name = text(lawyer.name) ?? "";
      const uf = text(lawyer.uf);
      const registration = text(lawyer.number);
      return uf && registration ? `${name} (${formatOab({ uf, number: registration })})`.trim() : name;
    })
    .filter(Boolean)
    .join(", ");
};
const caseNumbers = (row: PortfolioRow) =>
  Array.isArray(row.cases) && row.cases.length > 0 ? row.cases.map(String).join(", ") : null;

/** One column of a sheet: its key (the title's words), what it holds, its width and its value in a row. */
interface Column {
  key: string;
  kind?: XlsxKind;
  width: number;
  value: (row: PortfolioRow, words: PortfolioWords) => XlsxCell;
}

const CASE: Column = { key: "case", kind: "number", width: 8, value: numberOf("case") };

const COLUMNS: Record<PortfolioSheet, readonly Column[]> = {
  clientes: [
    { key: "name", width: 32, value: field("name") },
    { key: "cpf", width: 16, value: masked("cpf", 11, formatCpf) },
    { key: "birth_date", kind: "date", width: 12, value: field("birth_date") },
    { key: "nationality", width: 14, value: field("nationality") },
    { key: "marital_status", width: 14, value: field("marital_status") },
    { key: "profession", width: 18, value: field("profession") },
    { key: "email", width: 28, value: field("email") },
    { key: "phone", width: 17, value: phone },
    { key: "postal_code", width: 11, value: masked("postal_code", 8, formatCep) },
    { key: "street", width: 28, value: field("street") },
    { key: "number", width: 8, value: field("number") },
    { key: "complement", width: 16, value: field("complement") },
    { key: "district", width: 18, value: field("district") },
    { key: "city", width: 18, value: field("city") },
    { key: "uf", width: 6, value: field("uf") },
    { key: "cases", width: 14, value: caseNumbers },
    { key: "created_at", kind: "moment", width: 17, value: field("created_at") },
    { key: "erased_on", kind: "date", width: 14, value: field("erased_on") },
  ],
  // General first: each case with its area and its kind; what only a module has goes in that module's sheet (F13).
  casos: [
    { key: "case", kind: "number", width: 8, value: numberOf("number") },
    { key: "client", width: 32, value: field("client") },
    { key: "area", width: 24, value: field("area") },
    { key: "case_type", width: 24, value: field("case_type") },
    { key: "stage", width: 22, value: said("stage", "stage") },
    { key: "origin", width: 20, value: said("origin", "origin") },
    { key: "responsible", width: 24, value: field("responsible") },
    { key: "opened_at", kind: "moment", width: 17, value: field("opened_at") },
    { key: "close_reason", width: 30, value: field("close_reason") },
    { key: "is_test", width: 8, value: yes("is_test") },
  ],
  processos: [
    CASE,
    { key: "cnj", width: 27, value: cnj },
    { key: "court", width: 10, value: field("court") },
    { key: "kind", width: 18, value: said("kind", "kind") },
    { key: "status", width: 14, value: said("status", "lawsuit_status") },
    { key: "system", width: 10, value: said("system", "system") },
    { key: "comarca", width: 18, value: field("comarca") },
    { key: "unit", width: 26, value: field("unit") },
    { key: "class_name", width: 24, value: field("class_name") },
    { key: "filed_on", kind: "date", width: 12, value: field("filed_on") },
    { key: "forum", width: 20, value: forum },
    { key: "opponent", width: 28, value: field("opponent") },
    { key: "subject", width: 24, value: field("subject") },
    { key: "claimants", width: 32, value: field("claimants") },
    { key: "claim", kind: "number", width: 16, value: money("claim_cents") },
    { key: "lawyers", width: 36, value: lawyers },
  ],
  prazos: [
    CASE,
    { key: "cnj", width: 27, value: cnj },
    { key: "court", width: 10, value: field("court") },
    { key: "title", width: 30, value: field("title") },
    { key: "start_on", kind: "date", width: 12, value: field("start_on") },
    { key: "days", kind: "number", width: 7, value: numberOf("days") },
    { key: "counting", width: 14, value: said("counting", "counting") },
    { key: "due_on", kind: "date", width: 12, value: field("due_on") },
    { key: "internal_on", kind: "date", width: 12, value: field("internal_on") },
    { key: "status", width: 14, value: said("status", "deadline_status") },
    { key: "deadline_origin", width: 20, value: said("origin", "deadline_origin") },
    { key: "confirmed_on", kind: "date", width: 14, value: field("confirmed_on") },
    { key: "confirmed_alone", width: 12, value: yes("confirmed_alone") },
    { key: "done_at", kind: "moment", width: 17, value: field("done_at") },
    { key: "done_reason", width: 30, value: field("done_reason") },
  ],
  audiencias: [
    CASE,
    { key: "cnj", width: 27, value: cnj },
    { key: "court", width: 10, value: field("court") },
    { key: "hearing_kind", width: 26, value: said("kind", "hearing_kind") },
    // The day and the hour on the clock of the zone the next column names.
    { key: "day", kind: "date", width: 12, value: field("day") },
    { key: "time", width: 7, value: field("time") },
    { key: "zone", width: 22, value: zone },
    { key: "mode", width: 20, value: said("mode", "mode") },
    { key: "place", width: 28, value: field("place") },
    { key: "link", width: 32, value: field("link") },
    { key: "attendee", width: 24, value: field("attendee") },
    { key: "status", width: 12, value: said("status", "hearing_status") },
    { key: "cancel_reason", width: 28, value: field("cancel_reason") },
    { key: "result", width: 20, value: said("result", "result") },
    { key: "result_note", width: 30, value: field("result_note") },
    { key: "settlement", kind: "number", width: 14, value: money("settlement_cents") },
    { key: "settlement_due_on", kind: "date", width: 14, value: field("settlement_due_on") },
  ],
  documentos: [
    CASE,
    { key: "person", width: 28, value: field("person") },
    { key: "document", width: 24, value: said("kind", "document") },
    { key: "status", width: 18, value: said("state", "document_state") },
    { key: "source", width: 12, value: said("source", "source") },
    { key: "file", width: 32, value: field("name") },
    { key: "mime", width: 18, value: field("mime") },
    { key: "bytes", kind: "number", width: 12, value: numberOf("bytes") },
    { key: "pages", kind: "number", width: 8, value: numberOf("pages") },
    { key: "sent_at", kind: "moment", width: 17, value: field("sent_at") },
    { key: "decided_at", kind: "moment", width: 17, value: field("decided_at") },
    { key: "reason", width: 30, value: field("reason") },
    { key: "sha256", width: 30, value: field("sha256") },
  ],
  // The books (FI-076): every entry, the cancelled with when and why; every bill, with where it stands.
  lancamentos: [
    { key: "day", kind: "date", width: 12, value: field("occurred_on") },
    { key: "competence", kind: "date", width: 12, value: field("competence_on") },
    { key: "account", width: 22, value: field("account") },
    { key: "entry_kind", width: 20, value: said("entry_kind", "entry_kind") },
    { key: "category", width: 28, value: field("category") },
    { key: "center", width: 20, value: field("center") },
    { key: "value", kind: "number", width: 14, value: money("cents") },
    { key: "counterparty", width: 26, value: field("counterparty") },
    { key: "description", width: 32, value: field("description") },
    CASE,
    { key: "by_one", width: 10, value: yes("by_one") },
    { key: "cancelled_at", kind: "moment", width: 17, value: field("cancelled_at") },
    { key: "cancelled_reason", width: 30, value: field("cancelled_reason") },
  ],
  contas: [
    { key: "direction", width: 12, value: said("direction", "direction") },
    { key: "bill_status", width: 16, value: said("bill_status", "bill_status") },
    { key: "counterparty", width: 26, value: field("counterparty") },
    { key: "description", width: 32, value: field("description") },
    { key: "category", width: 28, value: field("category") },
    CASE,
    { key: "value", kind: "number", width: 14, value: money("cents") },
    { key: "paid", kind: "number", width: 14, value: money("paid_cents") },
    { key: "due_on", kind: "date", width: 12, value: field("due_on") },
    { key: "competence", kind: "date", width: 12, value: field("competence_on") },
    { key: "paid_on", kind: "date", width: 12, value: field("paid_on") },
    { key: "close_reason", width: 30, value: field("closed_reason") },
    { key: "by_one", width: 10, value: yes("by_one") },
  ],
};

/** Every column's key, for the words the server gives (portfolio.col.<key>). */
export const PORTFOLIO_COLUMN_KEYS: readonly string[] = [
  ...new Set(PORTFOLIO_SHEETS.flatMap((sheet) => COLUMNS[sheet].map((column) => column.key))),
];

/** A row as a line of its sheet, in the order of its columns. */
export const portfolioLine = (sheet: PortfolioSheet, row: PortfolioRow, words: PortfolioWords): XlsxCell[] =>
  COLUMNS[sheet].map((column) => column.value(row, words));

/** The file's name: the catalog's start, the firm's name as letters and dashes, the day. */
export function portfolioFileName(firm: string, day: string, words: PortfolioWords): string {
  const slug = firm
    .normalize("NFD")
    .replace(/[̀-ͯ]/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/gu, "-")
    .replace(/^-+|-+$/gu, "")
    .slice(0, 60);
  return `${[words.file, slug, day].filter(Boolean).join("-")}.xlsx`;
}

/**
 * The sheets of the file: what it is first (whose, when, how many rows each sheet holds, that the documents are their
 * index and never the files, how its moments read, and that it holds every client's personal data: a file travels
 * without the screen), then each sheet with the lines read for it.
 */
export function portfolioWorkbook(input: {
  firm: string;
  /** Brasília's day ("dd/mm/aaaa") and time it was made. */
  made: { day: string; time: string };
  lines: Record<PortfolioSheet, XlsxCell[][]>;
  words: PortfolioWords;
}): XlsxSheet[] {
  const { words } = input;
  const about: XlsxSheet = {
    sheet: words.about.sheet,
    plain: true,
    columns: [
      { title: words.about.title, width: 28 },
      { title: input.firm, width: 90 },
    ],
    rows: [
      [words.about.care, words.about.careLine],
      [words.about.made, fillIn(words.about.madeAt, input.made)],
      ...PORTFOLIO_SHEETS.map((sheet): XlsxCell[] => [
        words.sheets[sheet].name,
        rowsText(input.lines[sheet].length, words),
      ]),
      [words.about.files, words.about.filesLine],
      [words.about.times, words.about.timesLine],
    ],
  };
  return [
    about,
    ...PORTFOLIO_SHEETS.map((sheet): XlsxSheet => ({
      sheet: words.sheets[sheet].name,
      columns: COLUMNS[sheet].map((column) => ({
        title: words.columns[column.key] ?? column.key,
        kind: column.kind,
        width: column.width,
      })),
      rows: input.lines[sheet],
    })),
  ];
}
