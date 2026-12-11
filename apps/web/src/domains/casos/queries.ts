// The reads of the cases (docs/PLANO.md F3; parity CA-001, CA-016, CA-017, CA-081): each part of a screen is one read,
// pipelined in the request's one transaction with the viewer.
import type { CaseLine, CaseStage, CaseStep, CaseTab, Holder } from "@onejur/rules/caso";
import { read, type Claims, type Viewer } from "../../infra/db.ts";

/** What a case may be of: the firm's own areas and the area of each module it has. */
export interface CaseChoice {
  area_id: string;
  name: string;
  module_key: string | null;
}

export const CASE_VIEWS = ["abertos", "escritorio", "cliente", "parados", "encerrados"] as const;
export type CaseView = (typeof CASE_VIEWS)[number];

export interface CaseRow {
  id: string;
  number: number;
  people: string | null;
  area: string | null;
  module_key: string | null;
  stage: CaseStage;
  holder: Holder | null;
  why: string | null;
  stagnant: boolean;
  responsible: string | null;
  opened_at: string;
  total: string;
}

export type CaseCounts = Record<CaseView, number>;

export interface CasePerson {
  id: string;
  party: string;
  name: string;
  role: "author" | "guardian";
  cpf: string | null;
  birth_date: string | null;
}

export interface StoredState {
  holder: Holder;
  why: string;
  step: CaseStep;
  step_since: string;
  stagnant_after: string | null;
  flags: string[];
  lines: CaseLine[];
  tab_marks: Partial<Record<CaseTab, number>>;
  computed_at: string;
}

export interface CaseTop {
  id: string;
  number: number;
  area: string | null;
  module_key: string | null;
  case_type: string | null;
  origin: "hand" | "conversation" | "import" | "djen" | "passenger" | "agency";
  stage: CaseStage;
  stage_since: string;
  responsible_id: string | null;
  responsible: string | null;
  note: string | null;
  is_test: boolean;
  opened_at: string;
  opened_by: string | null;
  people: CasePerson[];
  state: StoredState | null;
  /** No state yet, or a fact moved after it: the worker is computing it. */
  updating: boolean;
}

export async function readCaseChoices(claims: Claims): Promise<{ viewer: Viewer; choices: CaseChoice[] }> {
  const { viewer, results } = await read(claims, (tx) => [tx<CaseChoice[]>`select * from api.case_choices()`] as const);
  return { viewer, choices: results[0] };
}

export interface CaseListQuery {
  view: CaseView;
  area: string | null;
  query: string | null;
  page: number;
  size: number;
}

export async function readCases(
  claims: Claims,
  q: CaseListQuery,
): Promise<{ viewer: Viewer; rows: CaseRow[]; counts: CaseCounts; choices: CaseChoice[] }> {
  const { viewer, results } = await read(
    claims,
    (tx) =>
      [
        tx<CaseRow[]>`select * from api.cases_list(${q.view}, ${q.area}::uuid, ${q.query}, ${q.page}, ${q.size})`,
        tx<Record<CaseView, string>[]>`select * from api.cases_counts(${q.area}::uuid)`,
        tx<CaseChoice[]>`select * from api.case_choices()`,
      ] as const,
  );
  const raw = results[1][0];
  const counts = Object.fromEntries(CASE_VIEWS.map((v) => [v, Number(raw?.[v] ?? 0)])) as CaseCounts;
  return { viewer, rows: results[0], counts, choices: results[2] };
}

export async function readCaseTop(claims: Claims, id: string): Promise<{ viewer: Viewer; top: CaseTop | null }> {
  const { viewer, results } = await read(
    claims,
    (tx) => [tx<CaseTop[]>`select * from api.case_top(${id}::uuid)`] as const,
  );
  return { viewer, top: results[0][0] ?? null };
}
