// The books' reports as pure rules of reading (docs/PLANO.md F10; FI-012, FI-067 to FI-075, FI-079; ONE's
// lib/finance/reports.ts, accountant-package.ts and export.ts, carried): what the database answered read into the
// shapes the page and the islands draw, the result of a month, the 13 weeks with the balance each leaves, the
// accountant's package as the sheets of one workbook and the entries as the lines of a file. Managerial, never the
// firm's accounting nor its Livro Caixa: OneJur computes no tax; only what was entered appears. Safe for the browser
// and the worker: no read, no write, no catalog (the words come in).
import type { XlsxCell, XlsxColumn, XlsxSheet } from "@onejur/documents/xlsx-write";
import { money } from "./money.ts";

export const DRE_ORDER = ["receita", "deducao", "custo", "despesa", "financeiro"] as const;
export type DreLine = (typeof DRE_ORDER)[number];

export const FLOW_ORDER = ["operacional", "investimento", "financiamento", "clientes"] as const;
export type FlowLine = (typeof FLOW_ORDER)[number];

export interface MonthLines {
  dre: { line: string; category: string; cents: number }[];
  distribution: number;
  losses: number;
  taxes: boolean;
  dfc: { line: string; cents: number }[];
  /** Income and expense by cost center, by competence; `center` null for what has none. */
  centers: { center: string | null; income: number; expense: number }[];
  /** The partners' categories by who was written, by the day of the cash. */
  partners: { partner: string; category: string; cents: number }[];
}

/** A month's budget against what came: positive figures, planned and what came. */
export interface Budget {
  rows: { categoryId: string; category: string; kind: string; planned: number; actual: number }[];
  outsideIncome: number;
  outsideExpense: number;
}

export interface MonthCheckRead {
  lines: number;
  accounts: number;
  apart: number;
}

export interface Report {
  /** The month's first day, "YYYY-MM-01". */
  month: string;
  today: string;
  openedOn: string;
  current: MonthLines;
  previous: MonthLines;
  lastYear: MonthLines;
  closing: {
    closedAt: string;
    byOne: boolean;
    closedBy: string | null;
    reopenedAt: string | null;
    reopenedBy: string | null;
    reopenReason: string | null;
    /** Entries the bank's statement brought into the month after it closed. */
    changedAfter: number;
  } | null;
  check: MonthCheckRead;
  budget: Budget;
}

type Raw = Record<string, unknown>;
const record = (value: unknown): Raw => (typeof value === "object" && value !== null ? (value as Raw) : {});
const whole = (value: unknown): number => {
  const number = typeof value === "string" && /^-?\d+$/u.test(value) ? Number(value) : value;
  return typeof number === "number" && Number.isFinite(number) ? Math.trunc(number) : 0;
};
const text = (value: unknown): string | null => (typeof value === "string" && value !== "" ? value : null);
const day = (value: unknown): string | null => {
  const said = text(value);
  return said && /^\d{4}-\d{2}-\d{2}/u.test(said) ? said.slice(0, 10) : null;
};
const list = (value: unknown): Raw[] =>
  Array.isArray(value) ? value.filter((row): row is Raw => typeof row === "object" && row !== null) : [];

function readLines(raw: unknown): MonthLines {
  const value = record(raw);
  return {
    dre: list(value.dre).map((row) => ({
      line: text(row.line) ?? "despesa",
      category: text(row.category) ?? "",
      cents: whole(row.cents),
    })),
    distribution: whole(value.distribution),
    losses: whole(value.losses),
    taxes: value.taxes === true,
    dfc: list(value.dfc).map((row) => ({ line: text(row.line) ?? "operacional", cents: whole(row.cents) })),
    centers: list(value.centers).map((row) => ({
      center: text(row.center),
      income: whole(row.income),
      expense: whole(row.expense),
    })),
    partners: list(value.partners).map((row) => ({
      partner: text(row.partner) ?? "",
      category: text(row.category) ?? "",
      cents: whole(row.cents),
    })),
  };
}

function readBudget(raw: unknown): Budget {
  const value = record(raw);
  return {
    rows: list(value.rows).flatMap((row) => {
      const categoryId = text(row.category_id);
      return categoryId
        ? [
            {
              categoryId,
              category: text(row.category) ?? "",
              kind: text(row.kind) ?? "expense",
              planned: whole(row.planned),
              actual: whole(row.actual),
            },
          ]
        : [];
    }),
    outsideIncome: whole(value.outside_income),
    outsideExpense: whole(value.outside_expense),
  };
}

/** The report the database answered (api.fin_report); null when it is not one (a read that failed is never a month). */
export function readReport(raw: unknown): Report | null {
  if (typeof raw !== "object" || raw === null) return null;
  const value = raw as Raw;
  const month = day(value.month);
  const today = day(value.today);
  const openedOn = day(value.opened_on);
  if (!month || !today || !openedOn) return null;
  const closing = record(value.closing);
  const check = record(value.check);
  return {
    month,
    today,
    openedOn,
    current: readLines(value.current),
    previous: readLines(value.previous),
    lastYear: readLines(value.last_year),
    closing: text(closing.closed_at)
      ? {
          closedAt: text(closing.closed_at)!,
          byOne: closing.by_one === true,
          closedBy: text(closing.closed_by),
          reopenedAt: text(closing.reopened_at),
          reopenedBy: text(closing.reopened_by),
          reopenReason: text(closing.reopen_reason),
          changedAfter: whole(closing.changed_after),
        }
      : null,
    check: { lines: whole(check.lines), accounts: whole(check.accounts), apart: whole(check.apart) },
    budget: readBudget(value.budget),
  };
}

/** A line's total of the income statement. */
export const lineTotal = (lines: MonthLines, line: DreLine): number =>
  lines.dre.filter((row) => row.line === line).reduce((sum, row) => sum + row.cents, 0);

/** The result: revenue less deductions, costs and expenses, the financial result, less the receivables written off. */
export const result = (lines: MonthLines): number =>
  DRE_ORDER.reduce((sum, line) => sum + lineTotal(lines, line), 0) - lines.losses;

/** A block's total of the cash flow. */
export const flowTotal = (lines: MonthLines, line: string): number =>
  lines.dfc.filter((row) => row.line === line).reduce((sum, row) => sum + row.cents, 0);

/** What the firm's own money did in the month: every block but the client's money. */
export const flowOwn = (lines: MonthLines): number =>
  lines.dfc.filter((row) => row.line !== "clientes").reduce((sum, row) => sum + row.cents, 0);

/**
 * How a budgeted category stands: what came against what was planned, by how much and by what share of the plan. An
 * expense over its plan, and an income under it, is what to look at.
 */
export function budgetStanding(row: Budget["rows"][number]): { difference: number; share: number; attention: boolean } {
  const difference = row.actual - row.planned;
  const share = row.planned > 0 ? Math.round((row.actual / row.planned) * 100) : 0;
  const attention = row.kind === "income" ? difference < 0 : difference > 0;
  return { difference, share, attention };
}

/** The change from one figure to another, in whole percent; null when there is nothing to compare with. */
export function changeOf(now: number, before: number): number | null {
  if (before === 0) return null;
  return Math.round(((now - before) / Math.abs(before)) * 100);
}

// ---------- The 13 weeks and the success expected ----------

export interface Forecast {
  today: string;
  balance: number;
  weeks: { startsOn: string; inCents: number; outCents: number; balance: number }[];
  /** The success fees expected from judgments won and settlements whose money did not come; never in the weeks. */
  expected: { cents: number; finalCents: number; lawsuits: number; cases: number };
}

/** The 13 weeks ahead, each with the balance it would leave; null when the answer is not one. */
export function readForecast(raw: unknown): Forecast | null {
  if (typeof raw !== "object" || raw === null) return null;
  const value = raw as Raw;
  const today = day(value.today);
  if (!today || !Array.isArray(value.weeks)) return null;
  let running = whole(value.balance);
  const expected = record(value.expected);
  return {
    today,
    balance: running,
    weeks: list(value.weeks).map((row) => {
      const inCents = whole(row.in_cents);
      const outCents = whole(row.out_cents);
      running += inCents - outCents;
      return { startsOn: day(row.starts_on) ?? "", inCents, outCents, balance: running };
    }),
    expected: {
      cents: whole(expected.cents),
      finalCents: whole(expected.final_cents),
      lawsuits: whole(expected.lawsuits),
      cases: whole(expected.cases),
    },
  };
}

// ---------- The invoices and the overdue ----------

export interface InvoiceRow {
  entryId: string;
  cents: number;
  occurredOn: string;
  competence: string;
  counterparty: string | null;
  category: string | null;
  caseId: string | null;
  caseNumber: number | null;
  invoice: {
    number: string;
    issuedOn: string;
    cents: number | null;
    taker: string | null;
    code: string | null;
    fileId: string | null;
  } | null;
}

/** The month's fees received with their invoices (api.fin_invoices); null when the answer is not a list. */
export function readInvoices(raw: unknown): InvoiceRow[] | null {
  if (!Array.isArray(raw)) return null;
  return list(raw).flatMap((row) => {
    const entryId = text(row.entry_id);
    if (!entryId) return [];
    const invoice = record(row.invoice);
    return [
      {
        entryId,
        cents: whole(row.cents),
        occurredOn: day(row.occurred_on) ?? "",
        competence: day(row.competence) ?? "",
        counterparty: text(row.counterparty),
        category: text(row.category),
        caseId: text(row.case_id),
        caseNumber: typeof row.case_number === "number" ? row.case_number : null,
        invoice: text(invoice.number)
          ? {
              number: text(invoice.number)!,
              issuedOn: day(invoice.issued_on) ?? "",
              cents: invoice.cents === null || invoice.cents === undefined ? null : whole(invoice.cents),
              taker: text(invoice.taker),
              code: text(invoice.code),
              fileId: text(invoice.file_id),
            }
          : null,
      },
    ];
  });
}

export interface Overdue {
  count: number;
  cents: number;
  oldest: string | null;
  first: {
    id: string;
    counterparty: string | null;
    description: string | null;
    caseId: string | null;
    caseNumber: number | null;
    dueOn: string;
    cents: number;
  }[];
}

/** "Valores em atraso" (api.fin_overdue); null when the reader reads no books or the answer is not one. */
export function readOverdue(raw: unknown): Overdue | null {
  if (typeof raw !== "object" || raw === null) return null;
  const value = raw as Raw;
  if (typeof value.count !== "number") return null;
  return {
    count: whole(value.count),
    cents: whole(value.cents),
    oldest: day(value.oldest),
    first: list(value.first).flatMap((row) => {
      const id = text(row.id);
      const dueOn = day(row.due_on);
      return id && dueOn
        ? [
            {
              id,
              counterparty: text(row.counterparty),
              description: text(row.description),
              caseId: text(row.case_id),
              caseNumber: typeof row.case_number === "number" ? row.case_number : null,
              dueOn,
              cents: whole(row.cents),
            },
          ]
        : [];
    }),
  };
}

// ---------- The month in the address ----------

/** The month a page reads from its address ("2026-11"), within the books' first month and today's; else today's. */
export function monthOfAddress(raw: string | null | undefined, today: string, openedOn: string | null): string {
  const current = `${today.slice(0, 7)}-01`;
  const first = openedOn ? `${openedOn.slice(0, 7)}-01` : null;
  if (!raw || !/^\d{4}-(0[1-9]|1[0-2])$/u.test(raw)) return current;
  const asked = `${raw}-01`;
  if (asked > current) return current;
  if (first && asked < first) return first;
  return asked;
}

/** The month before and after one ("YYYY-MM-01"), as the address writes them ("YYYY-MM"). */
export function monthStep(month: string, step: number): string {
  const [year, number] = month.split("-").map(Number) as [number, number];
  const date = new Date(Date.UTC(year, number - 1 + step, 1));
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
}

// ---------- The accountant's package ----------

/** A movement of the month for the package: never a name nor its words, only the case's number. */
export interface PackageMovement {
  day: string;
  account: string;
  kind: string;
  category: string | null;
  center: string | null;
  cents: number;
  caseNumber: number | null;
  byOne: boolean;
}

export interface PackageData {
  month: string;
  firm: string;
  lines: MonthLines;
  invoices: { cents: number; competence: string; caseNumber: number | null; invoice: string | null }[];
  movement: PackageMovement[];
}

/** What the package carries (api.fin_package, worker.finance_package_read); null when the answer is not one. */
export function readPackage(raw: unknown): PackageData | null {
  if (typeof raw !== "object" || raw === null) return null;
  const value = raw as Raw;
  const month = day(value.month);
  if (!month || !Array.isArray(value.movement) || !Array.isArray(value.invoices)) return null;
  return {
    month,
    firm: text(value.firm) ?? "",
    lines: readLines(value.lines),
    invoices: list(value.invoices).map((row) => ({
      cents: whole(row.cents),
      competence: day(row.competence) ?? "",
      caseNumber: typeof row.case_number === "number" ? row.case_number : null,
      invoice: text(row.invoice),
    })),
    movement: list(value.movement).map((row) => ({
      day: day(row.day) ?? "",
      account: text(row.account) ?? "",
      kind: text(row.kind) ?? "expense",
      category: text(row.category),
      center: text(row.center),
      cents: whole(row.cents),
      caseNumber: typeof row.case_number === "number" ? row.case_number : null,
      byOne: row.by_one === true,
    })),
  };
}

/** The words the package's sheets are written in, given by the server (no catalog travels). */
export interface PackageWords {
  dreSheet: string;
  dfcSheet: string;
  movementSheet: string;
  invoicesSheet: string;
  aboutSheet: string;
  /** "Relatório gerencial: não é a contabilidade nem o Livro Caixa." */
  managerial: string;
  /** With {firm} and {month}. */
  aboutLine: string;
  columns: {
    line: string;
    month: string;
    day: string;
    account: string;
    kind: string;
    category: string;
    center: string;
    value: string;
    case: string;
    byOne: string;
    competence: string;
    invoice: string;
  };
  lines: Record<DreLine | "losses" | "result" | "distribution", string>;
  flows: Record<FlowLine, string>;
  kinds: Record<string, string>;
  noCenter: string;
  noCase: string;
  yes: string;
}

const fill = (template: string, values: Record<string, string>): string =>
  template.replace(/\{([a-zA-Z]+)\}/gu, (_match, name: string) => values[name] ?? "");

const caseLabel = (number: number | null): string => (number === null ? "" : `#${number}`);

/**
 * The accountant's package of a month: what it is, the income statement, the cash flow, the month's movement and the
 * invoices, as the sheets of one workbook. The person's download (in the browser) and the e-mail to the accountant (in
 * the worker) write the very same file. Each case goes by its number and no client by name: the package leaves the firm.
 */
export function accountantPackage(data: PackageData, words: PackageWords, monthSaid: string): XlsxSheet[] {
  const lines = data.lines;
  const twoColumns: XlsxColumn[] = [
    { title: words.columns.line, width: 44 },
    { title: words.columns.month, kind: "number", width: 16 },
  ];
  const flows = FLOW_ORDER.filter((line) => lines.dfc.some((row) => row.line === line));
  return [
    {
      sheet: words.aboutSheet,
      plain: true,
      columns: [
        { title: words.aboutSheet, width: 24 },
        { title: data.firm, width: 80 },
      ],
      rows: [[words.managerial, fill(words.aboutLine, { firm: data.firm, month: monthSaid })]],
    },
    {
      sheet: words.dreSheet,
      columns: twoColumns,
      rows: [
        ...DRE_ORDER.map((line): XlsxCell[] => [words.lines[line], lineTotal(lines, line) / 100]),
        [words.lines.losses, -lines.losses / 100],
        [words.lines.result, result(lines) / 100],
        [words.lines.distribution, -lines.distribution / 100],
      ],
    },
    {
      sheet: words.dfcSheet,
      columns: twoColumns,
      rows: flows.map((line): XlsxCell[] => [words.flows[line], flowTotal(lines, line) / 100]),
    },
    {
      sheet: words.movementSheet,
      columns: [
        { title: words.columns.day, kind: "date", width: 12 },
        { title: words.columns.account, width: 22 },
        { title: words.columns.kind, width: 20 },
        { title: words.columns.category, width: 30 },
        { title: words.columns.center, width: 22 },
        { title: words.columns.value, kind: "number", width: 14 },
        { title: words.columns.case, width: 10 },
        { title: words.columns.byOne, width: 12 },
      ],
      rows: data.movement.map((row): XlsxCell[] => [
        row.day,
        row.account,
        words.kinds[row.kind] ?? row.kind,
        row.category ?? "",
        row.center ?? words.noCenter,
        row.cents / 100,
        caseLabel(row.caseNumber),
        row.byOne ? words.yes : "",
      ]),
    },
    {
      sheet: words.invoicesSheet,
      columns: [
        { title: words.columns.case, width: 12 },
        { title: words.columns.value, kind: "number", width: 14 },
        { title: words.columns.competence, kind: "date", width: 14 },
        { title: words.columns.invoice, width: 16 },
      ],
      rows: data.invoices.map((row): XlsxCell[] => [
        row.caseNumber === null ? words.noCase : caseLabel(row.caseNumber),
        row.cents / 100,
        row.competence,
        row.invoice ?? "",
      ]),
    },
  ];
}

/** The package's file name: "pacote-do-contador-2026-11.xlsx". */
export const packageFileName = (start: string, month: string): string => `${start}-${month.slice(0, 7)}.xlsx`;

// ---------- The entries as a file ----------

export interface ExportRow {
  occurredOn: string;
  competence: string;
  kind: string;
  cents: number;
  account: string;
  category: string | null;
  center: string | null;
  counterparty: string | null;
  description: string | null;
  caseNumber: number | null;
  byOne: boolean;
  cancelledReason: string | null;
}

/** The rows of the file of the entries (api.fin_entries_export); null when the answer is not one. */
export function readExportRows(raw: unknown): ExportRow[] | null {
  const value = record(raw);
  if (!Array.isArray(value.rows)) return null;
  return list(value.rows).map((row) => ({
    occurredOn: day(row.occurred_on) ?? "",
    competence: day(row.competence_on) ?? "",
    kind: text(row.kind) ?? "expense",
    cents: whole(row.cents),
    account: text(row.account) ?? "",
    category: text(row.category),
    center: text(row.center),
    counterparty: text(row.counterparty),
    description: text(row.description),
    caseNumber: typeof row.case_number === "number" ? row.case_number : null,
    byOne: row.by_one === true,
    cancelledReason: text(row.cancelled_reason),
  }));
}

export interface ExportWords {
  title: string;
  /** "Relatório gerencial: não é a contabilidade nem o Livro Caixa." */
  managerial: string;
  /** With {count}. */
  countLine: string;
  columns: {
    day: string;
    kind: string;
    account: string;
    category: string;
    center: string;
    counterparty: string;
    description: string;
    case: string;
    value: string;
    madeBy: string;
    state: string;
  };
  kinds: Record<string, string>;
  byOne: string;
  byPerson: string;
  inForce: string;
  /** With {reason}. */
  cancelled: string;
}

/** "03/11/2026" from "2026-11-03". */
export const brDay = (iso: string): string =>
  /^\d{4}-\d{2}-\d{2}$/u.test(iso) ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : iso;

/** The entries as the sheet of a workbook: the value as a number of reais, so a sum in Excel adds them. */
export function entriesSheet(rows: readonly ExportRow[], words: ExportWords): XlsxSheet {
  return {
    sheet: words.title,
    columns: [
      { title: words.columns.day, kind: "date", width: 12 },
      { title: words.columns.kind, width: 18 },
      { title: words.columns.account, width: 22 },
      { title: words.columns.category, width: 28 },
      { title: words.columns.center, width: 20 },
      { title: words.columns.counterparty, width: 26 },
      { title: words.columns.description, width: 36 },
      { title: words.columns.case, width: 8 },
      { title: words.columns.value, kind: "number", width: 14 },
      { title: words.columns.madeBy, width: 12 },
      { title: words.columns.state, width: 28 },
    ],
    rows: rows.map((row): XlsxCell[] => [
      row.occurredOn,
      words.kinds[row.kind] ?? row.kind,
      row.account,
      row.category,
      row.center,
      row.counterparty,
      row.description,
      row.caseNumber === null ? null : row.caseNumber,
      row.cents / 100,
      row.byOne ? words.byOne : words.byPerson,
      row.cancelledReason ? fill(words.cancelled, { reason: row.cancelledReason }) : words.inForce,
    ]),
  };
}

/** The entries as the columns and rows of a table in a PDF: who and what in one cell, the value as a person reads it. */
export function entriesTable(rows: readonly ExportRow[], words: ExportWords) {
  return {
    columns: [
      { title: words.columns.day, share: 1 },
      { title: words.columns.kind, share: 1.3 },
      { title: words.columns.account, share: 1.5 },
      { title: words.columns.category, share: 2 },
      { title: words.columns.counterparty, share: 2.6 },
      { title: words.columns.value, share: 1.3 },
      { title: words.columns.state, share: 1.6 },
    ],
    rows: rows.map((row) => {
      const who = [row.counterparty, row.description].filter((said): said is string => Boolean(said));
      return [
        brDay(row.occurredOn),
        words.kinds[row.kind] ?? row.kind,
        row.account,
        row.category ?? "",
        who.length > 0 ? who.map((said, index) => ({ text: said, soft: index > 0 })) : "",
        money(row.cents),
        [
          { text: row.cancelledReason ? fill(words.cancelled, { reason: row.cancelledReason }) : words.inForce },
          { text: row.byOne ? words.byOne : words.byPerson, soft: true },
        ],
      ];
    }),
  };
}
