// The shapes the conciliation's reads answer (docs/PLANO.md F10; FI-022), named once for the page and its islands.

export const LINE_VIEWS = ["esperam", "onejur", "todas"] as const;
export type LineView = (typeof LINE_VIEWS)[number];

export interface StatementRow {
  id: string;
  account_id: string;
  account_name: string;
  file_name: string;
  format: "ofx" | "csv" | "xlsx" | "pdf";
  status: "open" | "done" | "removed";
  starts_on: string | null;
  ends_on: string | null;
  bank_balance_cents: string | null;
  bank_balance_on: string | null;
  balance_gap_cents: string | null;
  lines_new: number;
  lines_known: number;
  lines_repeated: number;
  lines_waiting: number;
  lines_working: number;
  lines_by_one: number;
  pdf_state: "reading" | "read" | "refused" | null;
  pdf_problem: string | null;
  pdf_gap_cents: string | null;
  pdf_note: string | null;
  imported_at: Date;
  imported_by_name: string | null;
  removed_reason: string | null;
  removed_by_name: string | null;
}

export interface LineRow {
  id: string;
  statement_id: string;
  account_id: string;
  account_name: string;
  posted_on: string;
  cents: string;
  memo: string;
  state: "pending" | "entered" | "matched" | "ignored";
  waits: boolean;
  working: boolean;
  repeated: boolean;
  undone: boolean;
  decided_by_one: boolean;
  decided_rule: string | null;
  decided_by_name: string | null;
  decided_at: Date | null;
  entry_id: string | null;
  entry_kind: string | null;
  category_name: string | null;
  counterparty: string | null;
  suggested_category_id: string | null;
  suggested_category_name: string | null;
  suggested_counterparty: string | null;
  suggested_sure: boolean | null;
  total: string;
}

export interface LineCounts {
  esperam: number;
  onejur: number;
  todas: number;
  working: number;
}

export interface LineCandidates {
  line: {
    id: string;
    account_id: string;
    account_name: string;
    posted_on: string;
    cents: number;
    memo: string;
    state: LineRow["state"];
    undone: boolean;
    decided_by_one: boolean;
    decided_rule: string | null;
    repeat_of: { posted_on: string; memo: string; state: LineRow["state"] } | null;
  };
  suggestion: {
    category_id: string | null;
    category_name: string | null;
    category_kind: string | null;
    counterparty: string | null;
    sure: boolean;
  } | null;
  bills: { id: string; counterparty: string | null; description: string | null; rest_cents: number; due_on: string }[];
  entries: {
    id: string;
    occurred_on: string;
    counterparty: string | null;
    description: string | null;
    category_name: string | null;
  }[];
}
