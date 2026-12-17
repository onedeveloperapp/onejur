// The shapes the books' reads answer (docs/PLANO.md F10), named once for the pages and the islands.

export interface BooksAccount {
  id: string;
  kind: "bank" | "cash" | "card" | "receiving" | "custody";
  name: string;
  institution: string | null;
  number_tail: string | null;
  opening_cents?: number;
  closing_day?: number | null;
  due_day?: number | null;
  archived?: boolean;
  archived_reason?: string | null;
  balance_cents: number;
  client_money_cents?: number;
  lines_waiting: number;
  last_statement_on: string | null;
  bank_balance_on: string | null;
  gap_cents: number | null;
  used?: boolean;
}

export interface BooksCategory {
  id: string;
  kind: "income" | "expense" | "client_money" | "partner_in" | "partner_out" | "transfer";
  name: string;
  code: string | null;
  dre_line: string | null;
  dfc_line: string | null;
  archived: boolean;
  archived_reason: string | null;
  used: boolean;
}

export interface BooksCenter {
  id: string;
  name: string;
  area_id: string | null;
  archived: boolean;
  archived_reason: string | null;
}

export interface BooksRegisters {
  categories: BooksCategory[];
  centers: BooksCenter[];
  accounts: BooksAccount[];
}

/** Each "before" is null where the days it compares with come before the books first day: not counted, never a zero. */
export interface BooksNumbers {
  balance: number;
  balance_before: number | null;
  income: number;
  income_before: number | null;
  expense: number;
  expense_before: number | null;
  client_money: number;
  client_money_before: number | null;
}

export interface BooksLatest {
  id: string;
  kind: "income" | "expense" | "client_money" | "partner" | "transfer";
  cents: number;
  occurred_on: string;
  counterparty: string | null;
  description: string | null;
  by_one: boolean;
  category: string | null;
  account: string;
  transfer_id: string | null;
}

export interface BooksHome {
  opened_on: string;
  numbers: BooksNumbers;
  /** Whether the firm ever wrote an account, archived ones included: until then the books' own setup asks the first. */
  accounts_ever: boolean;
  accounts: BooksAccount[];
  latest: BooksLatest[];
}

export interface BooksPerson {
  user_id: string;
  name: string;
  firm_function: string;
  decides: boolean;
  level: "none" | "costs" | "view" | "operate" | "configure";
}

export const ENTRY_VIEWS = [
  "todos",
  "receitas",
  "despesas",
  "cliente",
  "separar",
  "socios",
  "transferencias",
  "automaticos",
  "cancelados",
] as const;
export type EntryView = (typeof ENTRY_VIEWS)[number];

export interface EntryRow {
  id: string;
  kind: "income" | "expense" | "client_money" | "partner" | "transfer";
  cents: string;
  occurred_on: string;
  competence_on: string;
  account_id: string;
  account_name: string;
  account_kind: string;
  category_name: string | null;
  center_name: string | null;
  counterparty: string | null;
  description: string | null;
  case_id: string | null;
  case_number: number | null;
  transfer_id: string | null;
  by_one: boolean;
  has_file: boolean;
  apart: boolean;
  in_custody: boolean;
  cancelled_reason: string | null;
  created_by_name: string | null;
  /** The statement's line it was written from: what OneJur wrote is undone from the entry by it. */
  line_id: string | null;
  total: string;
}

export type EntryCounts = Record<EntryView, number>;
