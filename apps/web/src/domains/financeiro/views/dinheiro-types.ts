// The shapes of the books' part "dinheiro" (docs/PLANO.md F10): a case's fees and costs and the clients' money, as the
// database answers them.

/** The views of the clients' parts (FI-065). */
export const SHARE_VIEWS = ["devidas", "atrasadas", "retidas", "repassadas"] as const;
export type ShareView = (typeof SHARE_VIEWS)[number];
export type ShareCounts = Record<ShareView, number>;

/** One client's part of a release (api.fin_shares). */
export interface ShareRow {
  id: string;
  case_id: string;
  case_number: number;
  person_name: string | null;
  minor: boolean;
  path: "firm" | "direct";
  received_cents: string;
  received_on: string;
  gross_cents: string;
  fees_cents: string;
  costs_cents: string;
  held_cents: string;
  held: { reason: string; cents: number }[];
  payable_cents: string;
  status: "owed" | "held" | "minor" | "paid" | "direct";
  due_on: string | null;
  paid_on: string | null;
  paid_by_one: boolean;
  hold_decision: "lowered" | "paid_whole" | "resent" | null;
  minor_order: "deposited" | "released" | "accounts" | null;
  client_confirmed_at: string | null;
  paper_id: string | null;
  paper_status: "owed" | "issued" | "failed" | "void" | null;
  paper_requested: boolean | null;
  paper_code: string | null;
  total: string;
}

/** The fees of a case or the firm's terms, as money and percents. */
export interface FeeValues {
  entry_cents: number;
  installments: number;
  installment_cents: number;
  monthly_cents: number;
  monthly_months: number;
  success_percent: number;
  success_min_cents: number;
  settlement_percent: number | null;
  hearing_cents: number;
  appeal_cents: number;
  late_fine_percent: number;
  late_interest_percent: number;
}

/** One cut of the firm's fee terms in force (api.fin_money_settings). */
export interface FeeTerms extends FeeValues {
  id: string;
  area_id: string | null;
  area: string | null;
  case_type: string | null;
  module_key: string | null;
  /** The module's name, where the terms are of one. */
  module: string | null;
  confirmed_at: string;
}

/**
 * The latest reading of the fee terms of the firm's contract (FI-042), to who decides: the values the rule kept, in the
 * columns of the terms, each only where the contract's words say it; `current` when it is of the contract as it is now.
 */
export interface FeeReading {
  status: "waiting" | "read" | "not_contract" | "failed";
  code: string | null;
  /** The name of the contract's model it read. */
  model: string | null;
  fees: Partial<Record<keyof FeeValues, number>>;
  read: (keyof FeeValues)[];
  dropped: (keyof FeeValues)[];
  note: string | null;
  asked_at: string;
  finished_at: string | null;
  current: boolean;
}

/** The books' settings of the clients' money and the fees (api.fin_money_settings). */
export interface MoneySettings {
  path: "firm" | "direct";
  configures: boolean;
  decides: boolean;
  /** The name of the firm's fee contract OneJur reads the terms from, to who decides; null with none. */
  contract: string | null;
  /** The latest reading of that contract's fee terms, to who decides; null before the first. */
  reading: FeeReading | null;
  terms: FeeTerms[];
  areas: { id: string; name: string }[];
  /** The firm's modules, by name. */
  modules: { key: string; name: string }[];
}

/** A case's money tab (api.case_tab_dinheiro): what each reader may read, the rest null. */
export interface CaseMoney {
  level: "none" | "costs" | "view" | "operate" | "configure";
  books_open: boolean;
  costs:
    | {
        id: string;
        description: string;
        cents: number;
        spent_on: string;
        paid_by: "firm" | "client";
        owed_by: "client" | "re" | null;
        has_file: boolean;
        absorbed: boolean;
        bill_status: string | null;
      }[]
    | null;
  fees: (FeeValues & { source: "terms" | "person"; set_at: string; bills_at: string | null }) | null;
  has_terms: boolean | null;
  splits: { id: string; name: string; bar_registration: string; percent: number }[] | null;
  bills:
    | {
        id: string;
        source: string;
        origin_key: string | null;
        description: string | null;
        status: "open" | "paid";
        cents: number;
        paid_cents: number;
        due_on: string;
        paid_on: string | null;
        by_one: boolean;
        receipt: { id: string; status: string; requested: boolean; code: string | null } | null;
      }[]
    | null;
  path: {
    path: "firm" | "direct";
    chosen_by: "case" | "firm" | "default";
    court_accepts: boolean;
    case_choice: "firm" | "direct" | null;
  } | null;
  money_expected: boolean;
  lawsuits: { id: string; cnj: string | null; court: string }[] | null;
  alvaras:
    | {
        fact: string;
        lawsuit: string;
        cents: number | null;
        received_on: string | null;
        received_cents: number | null;
        release: "pending" | "split" | null;
      }[]
    | null;
}

/** The client's money on their link (part of api.link_view): null while the firm's books are closed. */
export interface LinkMoney {
  expected: boolean;
  shares: {
    id: string;
    minor: boolean;
    gross_cents: number;
    fees_cents: number;
    costs_cents: number;
    held_cents: number;
    payable_cents: number;
    status: "owed" | "held" | "minor" | "paid" | "direct";
    due_on: string | null;
    paid_on: string | null;
    confirmed_at: string | null;
    name: string | null;
  }[];
  account: { kind: "pix" | "conta"; ends: string; bank: string | null } | null;
  papers: { id: string; kind: "recibo" | "prestacao"; cents: number; paid_on: string }[];
}
