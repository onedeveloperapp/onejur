// What the books' part "relatorios" reads (docs/PLANO.md F10; FI-067 to FI-075, FI-079): the report of a month with
// the 13 weeks, the month's invoices, the accountant and the packages sent, in one read; the package of a month for the
// download; the accountant for the settings' card; and "Valores em atraso" for the Hoje. Every read under the session.
import { read, type Claims, type Viewer } from "../../infra/db.ts";
import type { BooksRegisters } from "./views/types.ts";
import {
  readForecast,
  readInvoices,
  readOverdue,
  readPackage,
  readReport,
  type Forecast,
  type InvoiceRow,
  type Overdue,
  type Report,
} from "./views/relatorios.ts";

export interface Accountant {
  name: string;
  email: string;
  office: string | null;
  crc: string | null;
  at: string | null;
  by: string | null;
}

export interface BudgetCategory {
  id: string;
  name: string;
  kind: string;
}

export interface PackageSend {
  state: "reserved" | "sending" | "sent" | "skipped" | "failed" | "unconfirmed";
  reason: string | null;
  email: string;
  at: string;
}

const accountantOf = (raw: unknown): Accountant | null => {
  if (typeof raw !== "object" || raw === null) return null;
  const value = raw as Record<string, unknown>;
  if (typeof value.name !== "string" || typeof value.email !== "string") return null;
  const text = (field: unknown) => (typeof field === "string" && field !== "" ? field : null);
  return {
    name: value.name,
    email: value.email,
    office: text(value.office),
    crc: text(value.crc),
    at: text(value.at),
    by: text(value.by),
  };
};

const sendsOf = (raw: unknown): PackageSend[] =>
  Array.isArray(raw)
    ? raw.flatMap((row) => {
        const value = (typeof row === "object" && row !== null ? row : {}) as Record<string, unknown>;
        return typeof value.state === "string" && typeof value.at === "string"
          ? [
              {
                state: value.state as PackageSend["state"],
                reason: typeof value.reason === "string" ? value.reason : null,
                email: typeof value.email === "string" ? value.email : "",
                at: value.at,
              },
            ]
          : [];
      })
    : [];

/**
 * The page of the reports of a month ("YYYY-MM-01"), in one transaction: the report, the 13 weeks, the month's
 * invoices, the accountant and the packages of the month sent. Each null where the reader reads no books.
 */
export async function readReportsPage(
  claims: Claims,
  month: string,
): Promise<{
  viewer: Viewer;
  report: Report | null;
  forecast: Forecast | null;
  invoices: InvoiceRow[] | null;
  accountant: Accountant | null;
  sends: PackageSend[];
  /** The categories a budget takes: of income, of expense and the partners' out but the profits, not archived. */
  categories: BudgetCategory[];
}> {
  const { viewer, results } = await read(
    claims,
    (tx) =>
      [
        tx<{ v: unknown }[]>`select api.fin_report(${month}::date) as v`,
        tx<{ v: unknown }[]>`select api.fin_forecast() as v`,
        tx<{ v: unknown }[]>`select api.fin_invoices(${month}::date) as v`,
        tx<{ v: unknown }[]>`select api.fin_accountant() as v`,
        tx<{ v: unknown }[]>`select api.fin_package_sends(${month}::date) as v`,
        tx<{ v: BooksRegisters | null }[]>`select api.fin_registers() as v`,
      ] as const,
  );
  return {
    viewer,
    report: readReport(results[0][0]?.v),
    forecast: readForecast(results[1][0]?.v),
    invoices: readInvoices(results[2][0]?.v),
    accountant: accountantOf(results[3][0]?.v),
    sends: sendsOf(results[4][0]?.v),
    categories: (results[5][0]?.v?.categories ?? [])
      .filter(
        (category) =>
          !category.archived &&
          (category.kind === "income" || category.kind === "expense" || category.kind === "partner_out") &&
          category.dre_line !== "fora",
      )
      .map((category) => ({ id: category.id, name: category.name, kind: category.kind })),
  };
}

/**
 * The accountant's package of a month for the download in the browser, as the database answered it (the browser reads
 * it with the same rule, readPackage); null where the reader reads no books or the answer is not a package.
 */
export async function readMonthPackage(claims: Claims, month: string): Promise<{ viewer: Viewer; raw: unknown }> {
  const { viewer, results } = await read(
    claims,
    (tx) => [tx<{ v: unknown }[]>`select api.fin_package(${month}::date) as v`] as const,
  );
  const raw = results[0][0]?.v ?? null;
  return { viewer, raw: readPackage(raw) ? raw : null };
}

/** The firm's accountant, for the card of the books' settings. */
export async function readAccountant(claims: Claims): Promise<{ viewer: Viewer; accountant: Accountant | null }> {
  const { viewer, results } = await read(
    claims,
    (tx) => [tx<{ v: unknown }[]>`select api.fin_accountant() as v`] as const,
  );
  return { viewer, accountant: accountantOf(results[0][0]?.v) };
}

/** "Valores em atraso" on the Hoje: null where the reader reads no books or they are closed. */
export async function readOverdueValues(claims: Claims): Promise<{ viewer: Viewer; overdue: Overdue | null }> {
  const { viewer, results } = await read(
    claims,
    (tx) => [tx<{ v: unknown }[]>`select api.fin_overdue() as v`] as const,
  );
  return { viewer, overdue: readOverdue(results[0][0]?.v) };
}
