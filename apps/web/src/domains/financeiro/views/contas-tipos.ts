// The shapes the bills' reads answer (docs/PLANO.md F10; FI-029, FI-036), named once for the page, its panels and the
// islands.
import type { KeptStep } from "@onejur/rules/cobranca";

export const BILL_VIEWS = ["pagar", "receber", "vencidas", "cobrar", "pagas", "fechadas"] as const;
export type BillView = (typeof BILL_VIEWS)[number];
export type BillCounts = Record<BillView, number>;

export const BILL_ORDERS = ["vencimento", "valor"] as const;
export type BillOrder = (typeof BILL_ORDERS)[number];

/** Where a bill stands on a day, in words, and whether it is late. */
export interface BillsStanding {
  text: string;
  late: boolean;
}

export type BillStatus = "open" | "paid" | "cancelled" | "renegotiated" | "written_off";

/** A step of a bill's reminders as the database keeps it. */
export type BillStep = KeptStep;

export interface BillRow {
  id: string;
  direction: "pay" | "receive";
  status: BillStatus;
  counterparty: string | null;
  description: string | null;
  category_id: string | null;
  category_name: string | null;
  center_name: string | null;
  case_id: string | null;
  case_number: number | null;
  client_name: string | null;
  client_chosen: boolean;
  cents: string;
  paid_cents: string;
  rest_cents: string;
  due_on: string;
  competence_on: string;
  paid_on: string | null;
  typed_line: string | null;
  file_id: string | null;
  series_id: string | null;
  series_index: number | null;
  series_total: number | null;
  source: string;
  by_one: boolean;
  closed_reason: string | null;
  extra_cents: string;
  discount_cents: string;
  fine_cents: string;
  interest_cents: string;
  unsplit_cents: string;
  split_contract: boolean;
  late_fine_percent: string | null;
  late_interest_percent: string | null;
  receipt: "owed" | "issued" | "failed" | "void" | null;
  remind_off_reason: string | null;
  pay_link: string | null;
  steps: BillStep[] | null;
  total: string;
}

export interface BillSeries {
  id: string;
  direction: "pay" | "receive";
  counterparty: string | null;
  category: string | null;
  cents: number;
  day: number;
  status: "active" | "stopped";
  stopped_reason: string | null;
  next_due_on: string | null;
}

export interface BillImport {
  id: string;
  file_name: string | null;
  state: string;
  at: string;
  created: number;
  exists: number;
  refused: number;
  reverted: number;
  kept: number;
}

export const AGING_BANDS = ["1-30", "31-60", "61-90", "91-180", "180+"] as const;
export type AgingBand = (typeof AGING_BANDS)[number];

export interface BillNumbers {
  today: string;
  opened: boolean;
  reminders_on: boolean;
  way_to_pay: boolean;
  month: { receive: number; pay: number; late: number; late_count: number; received: number };
  aging: {
    count: number;
    cents: number;
    bands: { band: AgingBand; count: number; cents: number }[];
    clients: { name: string; count: number; cents: number }[];
  };
  old_count: number;
  series: BillSeries[];
  imports: BillImport[];
}

export interface BillPayment {
  id: string;
  paid_on: string;
  base_cents: number;
  extra_cents: number;
  discount_cents: number;
  fine_cents: number;
  interest_cents: number;
  split_by: "person" | "contract" | null;
  by_one: boolean;
  undone: boolean;
  account: string | null;
  /** The statement's line it was read from, when it was. */
  line: string | null;
}

export interface BillDetail {
  id: string;
  direction: "pay" | "receive";
  status: BillStatus;
  counterparty: string | null;
  description: string | null;
  category_id: string | null;
  category_name: string | null;
  cost_center_id: string | null;
  case_id: string | null;
  case_number: number | null;
  person_id: string | null;
  cents: number;
  paid_cents: number;
  rest_cents: number;
  due_on: string;
  competence_on: string;
  paid_on: string | null;
  typed_line: string | null;
  barcode: string | null;
  file_id: string | null;
  series_id: string | null;
  series_index: number | null;
  series_total: number | null;
  source: string;
  by_one: boolean;
  closed_reason: string | null;
  pay_link: string | null;
  remind_off_reason: string | null;
  editable: boolean;
  payments: BillPayment[];
  /** The client's receipt of the latest payment: where it stands, whether "Emitir" was asked, its code once issued. */
  receipt: {
    id: string;
    status: "owed" | "issued" | "failed" | "void";
    requested: boolean;
    code: string | null;
  } | null;
  terms: { fine_percent: number; interest_percent: number } | null;
  reminder: {
    on: boolean;
    way_to_pay: boolean;
    client: { person_id: string; name: string; chosen: boolean; phone: boolean } | null;
    proposal: { person_id: string; name: string } | null;
    case_people: { person_id: string; name: string }[];
    steps: BillStep[];
  } | null;
}

export interface PaymentInfo {
  pix_kind: string | null;
  pix_key: string | null;
  beneficiary: string | null;
  link: string | null;
  reminders_on: boolean;
  reminders_at: string | null;
  manages: boolean;
  configures: boolean;
}
