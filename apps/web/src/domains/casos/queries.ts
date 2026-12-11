// The reads of the cases (docs/PLANO.md F3; parity CA-001, CA-016, CA-017, CA-081): each part of a screen is one read,
// pipelined in the request's one transaction with the viewer.
import type { ScriptDocumentKind } from "@onejur/rules/area-script";
import type { CaseLine, CaseStage, CaseStep, CaseTab, Holder } from "@onejur/rules/caso";
import { asServer, read, type Claims, type Viewer } from "../../infra/db.ts";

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
  /** The newest client's link of the case, never its token. */
  link: CaseLink | null;
  /** The firm's name, said to the client in the link's message. */
  firm: string;
}

export interface CaseLink {
  id: string;
  /** Not ended and within its days. */
  live: boolean;
  made_at: string;
  expires_at: string;
  sent_at: string | null;
  sent_how: "copied" | "whatsapp" | null;
  opened_at: string | null;
  ended_at: string | null;
  end_reason: "renewed" | "by_firm" | "case_ended" | "party_left" | null;
  opens: number;
  last_at: string | null;
  /** The claimant's phone, to open the link on WhatsApp. */
  phone: string | null;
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

/** What the client's page by token shows (parity CA-063, CA-066, CA-067): the token resolved once, in one read. */
export type LinkView =
  | { state: "none" }
  | { state: "ended" | "expired"; firm: LinkFirm }
  | {
      state: "open";
      firm: LinkFirm;
      expires_at: string;
      person: { first_name: string } | null;
      case: { number: number; area: string | null; stage: CaseStage; holder: string | null; why: string | null } | null;
      needs: LinkNeed[];
      /** How many more files the link takes. */
      files_left: number;
    };

/** The states of a thing the case asks of its client. */
export type NeedState = "owed" | "sending" | "checking" | "to_decide" | "accepted" | "refused" | "not_have";
export type DocumentKind = ScriptDocumentKind;

/** A thing the case asks, as its client sees it. */
export interface LinkNeed {
  id: string;
  key: string;
  /** The name the area's script asks it by; null for the identity and the proof of address asked by default. */
  name: string | null;
  kind: DocumentKind;
  essential: boolean;
  state: NeedState;
  /** Refused: why, in words the client reads. */
  reason: string | null;
  /** How many files the client sent for it. */
  sent: number;
}

/** A document of a case, as the firm's card reads it. */
export interface CaseDocument {
  id: string;
  state: "checking" | "to_decide" | "accepted" | "refused" | "failed";
  source: "client" | "firm";
  suggestion: "accept" | "refuse" | null;
  hold: "identity_other_name" | "address_other_name" | "address_day_unread" | null;
  reason: string | null;
  identified: string | null;
  note: string | null;
  name_on_document: string | null;
  name_matches: "sim" | "nao" | "sem_nome" | null;
  failed_code: string | null;
  decided_how: "onejur" | "person" | null;
  decided_by: string | null;
  decided_at: string | null;
  sent_at: string;
  file: { name: string; mime: string; bucket: string; path: string; state: "reserved" | "stored" | "rejected" };
}

/** A thing the case asks, with the documents that answered it. */
export interface CaseNeed {
  id: string;
  party: string | null;
  person: string | null;
  key: string;
  name: string | null;
  kind: DocumentKind;
  essential: boolean;
  state: NeedState;
  state_since: string;
  reason: string | null;
  documents: CaseDocument[];
}

export type PaperState = "issuing" | "incomplete" | "issued" | "failed" | "cancelled";
export type PaperMissing = "grantor_cpf" | "grantor_address" | "attorneys";

/** A paper a client of the case signs (parity CA-047), with the version issued and its public code. */
export interface CasePaper {
  id: string;
  kind: "power_of_attorney";
  model: string;
  state: PaperState;
  state_since: string;
  missing: PaperMissing[] | null;
  problem: string | null;
  person: string;
  person_id: string;
  cancelled_by: string | null;
  cancel_reason: string | null;
  document: {
    id: string;
    code: string;
    version: number;
    issued_at: string;
    state: "issued" | "revoked";
    file: { name: string; bucket: string; path: string; state: string };
  } | null;
}

/** The papers card of a case, in one read. */
export async function readCasePapers(claims: Claims, id: string): Promise<CasePaper[]> {
  const { results } = await read(
    claims,
    (tx) => [tx<{ papers: CasePaper[] }[]>`select api.case_papers(${id}::uuid) as papers`] as const,
  );
  return results[0][0]?.papers ?? [];
}

/** The documents card of a case: what it asks and what answered, in one read. */
export async function readCaseDocuments(claims: Claims, id: string): Promise<CaseNeed[]> {
  const { results } = await read(
    claims,
    (tx) => [tx<{ needs: CaseNeed[] }[]>`select api.case_documents(${id}::uuid) as needs`] as const,
  );
  return results[0][0]?.needs ?? [];
}

export interface LinkFirm {
  name: string;
  color: string | null;
  logo: { bucket: string; path: string } | null;
}

const TOKEN = /^[A-Za-z0-9_-]{16,64}$/u;

/**
 * The client's page by its token, read by the app's server role (never a session). `count` false for a messenger's
 * preview robot, which leaves no trace.
 */
export async function readLinkView(token: string, count: boolean): Promise<LinkView> {
  if (!TOKEN.test(token)) return { state: "none" };
  const rows = await asServer((tx) => tx<{ view: LinkView }[]>`select api.link_view(${token}, ${count}) as view`);
  return rows[0]?.view ?? { state: "none" };
}
