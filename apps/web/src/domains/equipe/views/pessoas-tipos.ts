// The shapes of the team's part "pessoas" (parity TR-059 to TR-066): the Time as api.team_people answers it, what the
// pages ask of who reads (api.team_frame), and a month of the payroll with its lines. Days come as text (YYYY-MM-DD),
// as the database gives them; a salary is never in the Time's shapes.
import type { TeamBond } from "@onejur/rules/vinculo";

export interface TeamFrame {
  manages: boolean;
  decides: boolean;
  books: "none" | "costs" | "view" | "operate" | "configure";
  today: string;
  people: number;
  invitations: number;
  admissions: number;
  gone: number;
  /** Whether who reads sees the tab of the vacancies: who manages the selection, or who interviews for an open one. */
  hiring: boolean;
}

export interface TimePerson {
  /** Null for a member the Time has no row of yet. */
  id: string | null;
  user_id: string | null;
  name: string;
  email: string | null;
  job_title: string | null;
  bond: TeamBond | null;
  cost_center_id: string | null;
  cost_center: string | null;
  admitted_on: string | null;
  left_on: string | null;
  left_kind: "registered" | "account_removed" | "left_firm" | null;
  /** Only to who manages the team. */
  left_reason: string | null;
  cpf: string | null;
  file_id: string | null;
  member: boolean;
  access_ended_at: Date | null;
  invitation_until: Date | null;
}

export interface CostCenter {
  id: string;
  name: string;
}

export interface PayrollMonthState {
  month: string;
  opened: boolean;
  status: "open" | "closed";
  reading_id: string | null;
  reading_status: "waiting" | "done" | "failed" | null;
  reading_code: string | null;
  file_id: string | null;
  read_at: Date | null;
  read_by: string | null;
  pay_on: string | null;
  closed_at: Date | null;
  closed_by: string | null;
  total_cents: string | null;
  lines: number;
  kept: number;
  unmatched: number;
  missing_values: number;
  writes: boolean;
  books_open: boolean;
}

export interface PayrollLineRow {
  id: string;
  report_name: string;
  report_cpf: string | null;
  person_id: string | null;
  person: string | null;
  bond: TeamBond | null;
  cost_center: string | null;
  gross_cents: string | null;
  charges_cents: string | null;
  benefits_cents: string | null;
  net_cents: string | null;
  read_fields: string[];
  set_aside: boolean;
}

export interface PayrollMissing {
  id: string;
  name: string;
  bond: TeamBond | null;
  admitted_on: string | null;
}

export interface PayrollMonthRow {
  month: string;
  status: "open" | "closed";
  lines: number;
  pay_on: string | null;
  total_cents: string | null;
  closed_at: Date | null;
  closed_by: string | null;
}

/** What came of an admission, as its panel says it: a refusal's code (and the field it is of), or who joined. */
export type AdmitOutcome =
  | { code: string; field?: string }
  | { code: null; name: string; email: string | null; link: string | null; pops: number };
