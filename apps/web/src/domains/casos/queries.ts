// The reads of the cases (docs/PLANO.md F3; parity CA-001, CA-016, CA-017, CA-081): each part of a screen is one read,
// pipelined in the request's one transaction with the viewer.
import type { PaperMissing } from "@onejur/rules/papeis";
import type { ScriptDocumentKind } from "@onejur/rules/area-script";
import type { CaseLine, CaseStage, CaseStep, CaseTab, Holder } from "@onejur/rules/caso";
import { asServer, read, type Claims, type Viewer } from "../../infra/db.ts";
import {
  deadlineCounts,
  deadlineLinesInput,
  decideDeadlineLines,
  numbersOf,
  type DeadlineContext,
  type DeadlineCounts,
  type DecidedLine,
} from "./views/deadline-import.ts";

/** What a case may be of: the firm's own areas and the area of each module it has. */
export interface CaseChoice {
  area_id: string;
  name: string;
  module_key: string | null;
}

/** The views of the list: the ones its tabs show, then the month's, which its numbers open. */
export const CASE_VIEWS = [
  "abertos",
  "escritorio",
  "cliente",
  "tribunal",
  "parados",
  "encerrados",
  "novos_mes",
  "ajuizados_mes",
  "encerrados_mes",
  // Every case, open or ended: what a number of the marketing opens with its cut (marketing-6), never a tab of its own.
  "todos",
] as const;
export type CaseView = (typeof CASE_VIEWS)[number];
/** The views the list's tabs show. */
export const CASE_TAB_VIEWS = ["abertos", "escritorio", "cliente", "tribunal", "parados", "encerrados"] as const;
/** The month's numbers: each opens its view. */
export const CASE_MONTH = ["abertos", "novos_mes", "ajuizados_mes", "encerrados_mes"] as const;

export interface CaseRow {
  id: string;
  number: number;
  people: string | null;
  area: string | null;
  module_key: string | null;
  case_type: string | null;
  /** The number of its lawsuit, 20 digits, when it has one. */
  lawsuit: string | null;
  stage: CaseStage;
  holder: Holder | null;
  why: string | null;
  stagnant: boolean;
  responsible: string | null;
  opened_at: string;
  /** A test case says "Teste" wherever it is listed (TR-055). */
  is_test: boolean;
  total: string;
}

export type CaseCounts = Record<CaseView, number> & {
  /** The same days of the month before. */
  before: Record<(typeof CASE_MONTH)[number], number>;
};

/** A kind of case the firm's cases are of, with how many. */
export interface CaseType {
  case_type: string;
  cases: string;
}

/** A lawsuit of a case, as the court writes it. */
export interface CaseLawsuit {
  cnj: string;
  court: string;
  kind: "juizado" | "comum" | null;
  unit: string | null;
  comarca: string | null;
  class_name: string | null;
  filed_on: string | null;
  origin: "import" | "filing" | "djen";
}

/** One thing that happened in a case: ids and numbers, never words. */
export interface CaseEvent {
  id: string;
  kind: string;
  actor_type: "person" | "support" | "system" | "ai" | "client";
  actor: string | null;
  detail: Record<string, unknown>;
  at: string;
}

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
  origin: "hand" | "conversation" | "ads" | "import" | "djen" | "passenger" | "agency";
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
  /** Since when the worker was asked the case's state again; null when nothing is queued. */
  updating_since: string | null;
  /** The newest client's link of the case, never its token. */
  link: CaseLink | null;
  /** Whether the firm's WhatsApp is connected: OneJur then sends the client's link itself (AT-047). */
  whatsapp_on: boolean;
  /** The firm's name, said to the client in the link's message. */
  firm: string;
  lawsuits: CaseLawsuit[];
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
  /** The kind of case, as the cases write it. */
  type: string | null;
  query: string | null;
  page: number;
  size: number;
  /**
   * A cut of the control of the cases (/controladoria, TR-054), or of the marketing's numbers (marketing-6): the list
   * keeps only its cases, as its number counts.
   */
  cut?: Readonly<Record<string, string | boolean | { from: string; to: string } | readonly string[]>> | null;
}

export async function readCases(
  claims: Claims,
  q: CaseListQuery,
): Promise<{ viewer: Viewer; rows: CaseRow[]; counts: CaseCounts; choices: CaseChoice[]; types: CaseType[] }> {
  const { viewer, results } = await read(
    claims,
    (tx) =>
      [
        tx<CaseRow[]>`
          select * from api.cases_list(${q.view}, ${q.area}::uuid, ${q.type}, ${q.query}, ${q.page}, ${q.size},
            ${q.cut ? tx.json(q.cut) : null}::jsonb)`,
        tx<Record<string, string>[]>`
          select * from api.cases_counts(${q.area}::uuid, ${q.type}, ${q.cut ? tx.json(q.cut) : null}::jsonb)`,
        tx<CaseChoice[]>`select * from api.case_choices()`,
        tx<CaseType[]>`select * from api.case_types(${q.area}::uuid)`,
      ] as const,
  );
  const raw = results[1][0];
  const counts = {
    ...Object.fromEntries(CASE_VIEWS.map((v) => [v, Number(raw?.[v] ?? 0)])),
    before: {
      abertos: Number(raw?.abertos_antes ?? 0),
      novos_mes: Number(raw?.novos_antes ?? 0),
      ajuizados_mes: Number(raw?.ajuizados_antes ?? 0),
      encerrados_mes: Number(raw?.encerrados_antes ?? 0),
    },
  } as CaseCounts;
  return { viewer, rows: results[0], counts, choices: results[2], types: results[3] };
}

/** The timeline of a case, the newest first, a page at a time (the events before `before`). */
export async function readCaseTimeline(
  claims: Claims,
  id: string,
  before: string | null,
): Promise<{ viewer: Viewer; events: CaseEvent[] }> {
  const { viewer, results } = await read(
    claims,
    (tx) => [tx<CaseEvent[]>`select * from api.case_timeline(${id}::uuid, ${before}::bigint, 20)`] as const,
  );
  return { viewer, events: [...results[0]] };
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
  | ({
      state: "open";
      firm: LinkFirm;
      expires_at: string;
      person: { first_name: string } | null;
      /** How many more files the link takes. */
      files_left: number;
      /** The process notices on the client's WhatsApp: whether they have one, and whether they stopped them. */
      notices: { phone: boolean; stopped: boolean } | null;
      /** The client's word about the firm's news (api.link_marketing): off once they said no. */
      marketing: { off: boolean } | null;
    } & LinkFacts);

/** What a client's link shows of their case (`private.link_facts`), which OneJur's turn tells the client too (AT-031). */
export interface LinkFacts {
  case: { number: number; area: string | null; stage: CaseStage; holder: string | null; why: string | null } | null;
  needs: LinkNeed[];
  /** What this client signs: open, with their own address at the provider, or signed. */
  signatures: LinkSignature[];
  /** The client's account: asked once the papers are signed, and the order of its facts to confirm. */
  account: LinkAccount;
  /** The lawyer who answers for the case, while still of the firm. */
  lawyer: string | null;
  /** The case's lawsuits. */
  lawsuits: LinkLawsuit[];
  /** The facts of the petition for the client to check (IA-044). */
  piece_facts: {
    status: "ready" | "confirmed" | "corrected";
    body: string;
    version: number;
    answered_at: string | null;
  } | null;
}

/** A lawsuit of the case as the client's page shows it (AT-031). */
export interface LinkLawsuit {
  cnj: string;
  court: string;
  court_name: string;
  comarca: string | null;
  unit: string | null;
  class_name: string | null;
  filed_on: string | null;
}

/** The client's account as their page shows it (parity CA-073). */
export interface LinkAccount {
  asked: boolean;
  /** Questions about what the account lacks, still open. */
  questions: { id: string; question: string }[];
  sent: number;
  transcribing: number;
  order: {
    state: "ordering" | "to_approve" | "ready" | "failed" | "rejected";
    answer: "confirmed" | "contested" | null;
    /** Only once it is the case's (ready). */
    chronology: string | null;
  } | null;
}

/** A paper the client signs, as their page shows it (parity CA-072). */
export interface LinkSignature {
  id: string;
  kind: "power_of_attorney" | "fee_contract";
  state: "open" | "signed";
  method: SignatureMethod;
  /** Their own address at the provider while it waits. */
  url: string | null;
  signed_at: string | null;
}

/** The page of the signature platform's stand-in (SIGNATURES_SIMULATOR): what a signer reads there. */
export interface SimulatorView {
  title: string;
  status: "pending" | "signed" | "refused" | "expired" | "cancelled";
  firm: string;
  signers: { name: string; signed_at: string | null }[];
}

export async function readSimulator(id: string): Promise<SimulatorView | null> {
  if (!/^sim_[A-Za-z0-9_-]{16,40}$/u.test(id)) return null;
  return asServer(async (tx) => {
    const [row] = await tx<{ v: SimulatorView | null }[]>`select api.simulator_view(${id}) as v`;
    return row?.v ?? null;
  });
}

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
  /** Who of the firm sent it, when it did not come from the client. */
  sent_by: string | null;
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
export type { PaperMissing };

/** A paper a client of the case signs (parity CA-047), with the version issued and its public code. */
export interface CasePaper {
  id: string;
  kind: "power_of_attorney" | "fee_contract";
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
  /** The newest request to sign the version the paper is at (parity CA-049); null while none was made. */
  envelope: CaseEnvelope | null;
}

export type EnvelopeState =
  "reserved" | "open" | "uncertain" | "failed" | "signed" | "refused" | "expired" | "cancelled";
export type SignatureMethod = "zapsign" | "d4sign" | "simulador";

export interface CaseEnvelope {
  id: string;
  method: SignatureMethod;
  state: EnvelopeState;
  state_since: string;
  problem: string | null;
  created_at: string;
  checked_at: string | null;
  /** Who asked it; null when OneJur sent it alone. */
  asked_by: string | null;
  cancelled_by: string | null;
  cancel_reason: string | null;
  signers: { name: string; signed_at: string | null }[];
  signed: { name: string; bucket: string; path: string; sha256: string; at: string } | null;
}

/** How the firm's papers go to be signed (parity CA-049, CA-050). */
export interface SignatureSetup {
  method: SignatureMethod | null;
  mode: "auto" | "approval";
  can_connect: boolean;
}

/** The papers card of a case and how its papers go to be signed, in one read. */
export async function readCasePapers(
  claims: Claims,
  id: string,
): Promise<{ papers: CasePaper[]; setup: SignatureSetup | null }> {
  const { results } = await read(
    claims,
    (tx) =>
      [
        tx<{ papers: CasePaper[] }[]>`select api.case_papers(${id}::uuid) as papers`,
        tx<{ setup: SignatureSetup | null }[]>`select api.firm_signature_setup() as setup`,
      ] as const,
  );
  return { papers: results[0][0]?.papers ?? [], setup: results[1][0]?.setup ?? null };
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

// ---------- The firm's people (parity CA-092, CA-096, CA-097): the list by stage of the funnel, a person's page in
// one read, and the search at the top of the logged area.

/** The stages of the funnel kept on each person, the cards over the list. */
export const FUNNEL_STAGES = ["client", "lead", "unqualified", "contact"] as const;
export type FunnelStage = (typeof FUNNEL_STAGES)[number];
/**
 * The other views of the list, in its menu (parity MK-021, MK-A11): every person by their cases and their word about
 * marketing, then the state of a client. Each group's title is no choice of its own, and each view is named in full,
 * since it is read alone ("Clientes ativos", never "Ativos" under a title). `private.people_view_ok` is their rule.
 */
export const PEOPLE_MENU = {
  people: ["todos", "em-andamento", "sem-caso", "sem-marketing"],
  clients: ["clientes-ativos", "inadimplentes", "ex-clientes"],
} as const;
export const PEOPLE_VIEWS = [...FUNNEL_STAGES, ...PEOPLE_MENU.people, ...PEOPLE_MENU.clients] as const;
export type PeopleView = (typeof PEOPLE_VIEWS)[number];

export interface PersonRow {
  id: string;
  full_name: string;
  cpf: string | null;
  phone: string | null;
  funnel_stage: FunnelStage;
  open_cases: number;
  closed_cases: number;
  /** A bill to receive the person answers for is past its day, as the books wrote it (FI-082); never the value. */
  overdue: boolean;
  total: string;
}

/** How many each view holds; who is in default only once the firm opened its books (null before: no such view). */
export type PeopleCounts = Record<Exclude<PeopleView, "inadimplentes">, number> & { inadimplentes: number | null };

export interface PeopleQuery {
  view: PeopleView;
  query: string | null;
  page: number;
  size: number;
  /** Who the firm serves (MK-021), in one of its areas or in all (null); left out where nobody reads it. */
  numbers?: { area: string | null };
}

/** One of the firm's areas, a module's (own false) only where the firm has it. */
export interface PeopleArea {
  id: string;
  name: string;
  own: boolean;
}

/** One tile of who the firm serves: its three largest parts, how many parts it has and the sum of them all. */
export interface PeopleTally {
  items: { key: string; name: string | null; count: number }[];
  distinct: number;
  whole: number;
}

export type PeopleDim = "channel" | "age" | "area" | "case_type" | "outcome" | "city" | "uf" | "profession";

/**
 * Who the firm serves (parity MK-021), read by `api.people_numbers`: with no area every person, else who has a case in
 * the area chosen. The standing is the menu's own rule, so with no area its numbers are the menu's views.
 */
export interface PeopleNumbers {
  area: PeopleArea | null;
  areas: PeopleArea[];
  registered: number;
  standing: { open: number; none: number; marketing_off: number };
  dims: Partial<Record<PeopleDim, PeopleTally>>;
}

export async function readPeople(
  claims: Claims,
  q: PeopleQuery,
): Promise<{ viewer: Viewer; rows: PersonRow[]; counts: PeopleCounts; numbers: PeopleNumbers | null }> {
  const { viewer, results } = await read(
    claims,
    (tx) =>
      [
        tx<PersonRow[]>`select * from api.people_list(${q.view}, ${q.query}, ${q.page}, ${q.size})`,
        tx<Record<string, string | null>[]>`select * from api.people_counts()`,
        // In the same pipeline: a search elsewhere (the books' client field) asks no numbers and runs nothing.
        tx<{ numbers: PeopleNumbers | null }[]>`
          select case when ${q.numbers !== undefined}::boolean
                      then api.people_numbers(${q.numbers?.area ?? null}::uuid) end as numbers`,
      ] as const,
  );
  const raw = results[1][0];
  // The view "sem-caso" is the column sem_caso; a count the database does not give (the books closed) stays null.
  const counts = Object.fromEntries(
    PEOPLE_VIEWS.map((v) => {
      const value = raw?.[v.replaceAll("-", "_")];
      return [v, v === "inadimplentes" && value == null ? null : Number(value ?? 0)];
    }),
  ) as PeopleCounts;
  return { viewer, rows: results[0], counts, numbers: results[2][0]?.numbers ?? null };
}

/** A field of the record read from a document: which document, of what kind. */
export interface ReadMark {
  document: string;
  kind: string;
}

export interface PersonRecord {
  id: string;
  full_name: string;
  cpf: string | null;
  birth_date: string | null;
  nationality: string | null;
  marital_status: string | null;
  profession: string | null;
  email: string | null;
  phone: string | null;
  postal_code: string | null;
  street: string | null;
  address_number: string | null;
  complement: string | null;
  district: string | null;
  city: string | null;
  uf: string | null;
  read: Record<string, ReadMark>;
  funnel_stage: FunnelStage;
  funnel_since: string;
  created_at: string;
  /** The person's word that they want no marketing, with how and who registered it (none: said on their link). */
  marketing_off: { at: string; how: "phone" | "message" | "in_person" | "link"; by: string | null } | null;
  /** The person's newest answer about the firm's broadcasts on the WhatsApp (D35), and its revocation. */
  broadcast: {
    answer: "yes" | "no";
    at: string;
    revoked_at: string | null;
    revoked_how: "sair" | "firm" | null;
  } | null;
  /** When the person's data was erased at their request (CA-098), and whether the reader decides for the firm. */
  erased_at: string | null;
  data_decides: boolean;
  /**
   * A bill to receive the person answers for is past its day (FI-082), written by the books: the day it fell due, never
   * the value, and whether the reader reads the books, for the way to them. Null when nothing is late or the firm's
   * books are closed.
   */
  overdue: { since: string; books: boolean } | null;
}

export interface PersonCase {
  id: string;
  number: number;
  area: string | null;
  stage: CaseStage;
  holder: Holder | null;
  why: string | null;
  stagnant: boolean;
  opened_at: string;
}

export interface PersonDocument {
  id: string;
  name: string;
  state: string;
  case: string;
  number: number;
  sent_at: string;
  file: { name: string; mime: string; bucket: string; path: string; state: string };
}

export interface PersonPaper {
  id: string;
  kind: "power_of_attorney" | "fee_contract";
  state: "issuing" | "incomplete" | "failed" | "issued" | "cancelled";
  case: string;
  number: number;
  signed: boolean;
  since: string;
}

export interface PersonConversation {
  id: string;
  wa_id: string;
  last_at: string | null;
  preview: string | null;
  holder: "onejur" | "person" | "phone";
  unread: number;
}

export interface PersonPage {
  person: PersonRecord;
  cases: PersonCase[];
  documents: PersonDocument[];
  papers: PersonPaper[];
  /** The person's conversations on the firm's WhatsApp (CA-096, F4). */
  conversations: PersonConversation[];
}

/** A person's page and what a case may be of, in one read; null page for a person not of the reader's firm. */
export async function readPerson(
  claims: Claims,
  id: string,
): Promise<{ viewer: Viewer; page: PersonPage | null; choices: CaseChoice[] }> {
  const { viewer, results } = await read(
    claims,
    (tx) =>
      [
        tx<{ page: PersonPage | null }[]>`select api.person_page(${id}::uuid) as page`,
        tx<CaseChoice[]>`select * from api.case_choices()`,
      ] as const,
  );
  return { viewer, page: results[0][0]?.page ?? null, choices: results[1] };
}

export interface FoundPerson {
  id: string;
  full_name: string;
  cpf: string | null;
  funnel_stage: FunnelStage;
}

export interface FoundCase {
  id: string;
  number: number;
  people: string | null;
  area: string | null;
  stage: CaseStage;
  holder: Holder | null;
}

export interface Found {
  people: FoundPerson[];
  cases: FoundCase[];
}

/** The search at the top: people first, then cases; nothing for fewer than two letters. */
export async function searchEverything(claims: Claims, query: string): Promise<{ viewer: Viewer; found: Found }> {
  const { viewer, results } = await read(
    claims,
    (tx) => [tx<{ found: Found | null }[]>`select api.search_everything(${query.slice(0, 80)}) as found`] as const,
  );
  return { viewer, found: results[0][0]?.found ?? { people: [], cases: [] } };
}

/** An area a line of an import may go to: the firm's own (law_area), or a module's while the firm has it. */
export interface ImportAreaChoice {
  id: string;
  name: string;
  law_area: string | null;
  module_key: string | null;
}

export type ImportCounts = Record<"lines" | "pending" | "created" | "exists" | "refused" | "kept" | "reverted", number>;

export interface ImportBatch {
  id: string;
  state: "received" | "applying" | "done" | "reverting" | "reverted";
  source: string | null;
  file_name: string | null;
  rows_total: number;
  created_at: string;
  committed_at: string | null;
  done_at: string | null;
  reverted_at: string | null;
  expires_at: string;
  mine: boolean;
  by: string | null;
  counts: ImportCounts;
}

export interface ImportView {
  can: boolean;
  limits: { max_rows: number; rows_per_call: number; oldest_filed_on: string; days_kept: number };
  courts: { acronym: string; segment: string; code: string }[];
  areas: ImportAreaChoice[];
  batches: ImportBatch[];
}

/** The import's screen in one read: who may, the limits, the courts, the areas and the latest batches. */
export async function readImport(claims: Claims): Promise<{ viewer: Viewer; view: ImportView | null }> {
  const { viewer, results } = await read(
    claims,
    (tx) => [tx<{ view: ImportView | null }[]>`select api.import_view() as view`] as const,
  );
  return { viewer, view: results[0][0]?.view ?? null };
}

export interface ImportLine {
  line: number;
  cnj: string | null;
  outcome: "refused" | "exists" | "kept";
  code: string | null;
  case_id: string | null;
  case_number: number | null;
}

/** The lines of a batch that did not go as they were, the first 200. */
export async function readImportLines(claims: Claims, batch: string): Promise<{ viewer: Viewer; lines: ImportLine[] }> {
  const { viewer, results } = await read(
    claims,
    (tx) => [tx<ImportLine[]>`select * from api.import_lines(${batch}::uuid)`] as const,
  );
  return { viewer, lines: [...results[0]] };
}

/** Which of some lawsuits' numbers the firm already has (a thousand a call). */
export async function readKnownLawsuits(claims: Claims, cnjs: string[]): Promise<{ viewer: Viewer; known: string[] }> {
  const clean = cnjs.filter((cnj) => /^[0-9]{20}$/.test(cnj)).slice(0, 1000);
  const { viewer, results } = await read(
    claims,
    (tx) => [tx<{ known: string[] | null }[]>`select api.import_known(${clean}::text[]) as known`] as const,
  );
  return { viewer, known: results[0][0]?.known ?? [] };
}

/** A spreadsheet of the previous system's open deadlines brought, with how its lines came out (parity TB-044). */
export interface DeadlineImportBatch {
  id: string;
  source: string | null;
  file_name: string | null;
  created_at: string;
  mine: boolean;
  by: string | null;
  counts: { lines: number } & DeadlineCounts;
}

export interface DeadlineImportView {
  can: boolean;
  max_lines: number;
  /** Deadlines brought that wait for who looks after the deadlines. */
  waiting: number;
  batches: DeadlineImportBatch[];
}

/** The part of /casos/importar that brings the previous system's open deadlines, in one read. */
export async function readDeadlineImport(claims: Claims): Promise<{ viewer: Viewer; view: DeadlineImportView | null }> {
  const { viewer, results } = await read(
    claims,
    (tx) => [tx<{ view: DeadlineImportView | null }[]>`select api.deadline_import_view() as view`] as const,
  );
  return { viewer, view: results[0][0]?.view ?? null };
}

/** What a line of the spreadsheet comes to, as the screen says it before anything is written. */
export type DeadlinePreviewLine = Pick<DecidedLine, "line" | "outcome" | "code" | "cnj" | "title" | "due_on" | "twin">;

export type DeadlinePreview =
  { ok: true; lines: DeadlinePreviewLine[]; counts: DeadlineCounts } | { ok: false; code: string };

/**
 * What each line of a spreadsheet of open deadlines would come to (parity TB-044), written nowhere: the import's rule
 * over what the firm has now, in one read. The lines as the browser read them, the first thousand.
 */
export async function previewDeadlineImport(
  claims: Claims,
  lines: unknown,
): Promise<{ viewer: Viewer | null; preview: DeadlinePreview }> {
  const parsed = deadlineLinesInput.safeParse(lines);
  if (!parsed.success) return { viewer: null, preview: { ok: false, code: "invalid" } };
  const numbers = numbersOf(parsed.data);
  const { viewer, results } = await read(
    claims,
    (tx) => [tx<{ c: DeadlineContext | null }[]>`select api.deadline_import_context(${numbers}::text[]) as c`] as const,
  );
  const context = results[0][0]?.c;
  if (!viewer.ok || !context) return { viewer, preview: { ok: false, code: viewer.ok ? "failed" : viewer.code } };
  const decided = decideDeadlineLines(parsed.data, context);
  return {
    viewer,
    preview: {
      ok: true,
      counts: deadlineCounts(decided),
      lines: decided.map(({ line, outcome, code, cnj, title, due_on, twin }) => ({
        line,
        outcome,
        code,
        cnj,
        title,
        due_on,
        twin,
      })),
    },
  };
}

/** One account of the client: who sent it, its text, where it stands. */
export interface CaseAccount {
  id: string;
  source: "link" | "firm" | "chat";
  kind: "audio" | "text";
  file_id: string | null;
  file: { name: string; mime: string; bucket: string; path: string; state: "reserved" | "stored" | "rejected" } | null;
  text: string | null;
  state: "transcribing" | "ready" | "failed";
  failed_code: string | null;
  created_at: string;
  ready_at: string | null;
  by: string | null;
  person: string | null;
}

/** The order of the case's facts OneJur wrote from the accounts. */
export interface AccountOrder {
  state: "ordering" | "to_approve" | "ready" | "failed" | "rejected";
  state_since: string;
  chronology: string | null;
  missing: string[];
  questions: string[];
  opponent: { nome: string; tipo?: "empresa" | "orgao" | "pessoa"; documento?: string } | null;
  place: { cidade: string; uf: string } | null;
  failed_code: string | null;
  approval_id: string | null;
  decided_how: "onejur" | "person" | null;
  rounds: number;
  client_answer: "confirmed" | "contested" | null;
  client_note: string | null;
  client_at: string | null;
  go_on_at: string | null;
  go_on_by: string | null;
  /** Still lacking past the rounds of questions: a sócio or an advogado goes on. */
  unanswered: boolean;
}

export interface CaseAccounts {
  accounts: CaseAccount[];
  /** Whether the reader may go on without the client's account (a partner or a lawyer, never in a visit). */
  can_go_on: boolean;
  order: AccountOrder | null;
  answers: {
    id: string;
    round: number;
    code: string;
    question: string;
    answer: string | null;
    answered_by: "client" | "firm" | null;
    channel: "link" | "whatsapp" | "firm" | null;
  }[];
}

/** The account of a case, for its card; null for a case not of the reader's firm. */
export async function readCaseAccounts(claims: Claims, id: string): Promise<CaseAccounts | null> {
  const { results } = await read(
    claims,
    (tx) => [tx<{ a: CaseAccounts | null }[]>`select api.case_accounts(${id}::uuid) as a`] as const,
  );
  return results[0][0]?.a ?? null;
}

/** A lawsuit of a case (TB-016), planned, filed or closed. */
export interface LawsuitRecord {
  id: string;
  status: "planned" | "filed" | "closed";
  cnj: string | null;
  court: string | null;
  court_name: string | null;
  comarca: string | null;
  unit: string | null;
  kind: "juizado" | "comum" | null;
  forum_basis: "domicile" | "event_place" | "defendant_seat" | "other" | null;
  forum_city: string | null;
  forum_uf: string | null;
  forum_reason: string | null;
  opponent_name: string | null;
  opponent_doc: string | null;
  /** Every opposing party in order, the first being opponent_name (a lawsuit may have more than one). */
  opponents: { name: string | null; doc: string | null }[];
  subject: string | null;
  family: string | null;
  origin: string;
  to_check: string[];
  confirmed_at: string | null;
  confirmed_by: string | null;
  filed_on: string | null;
  system: string | null;
  system_approved_at: string | null;
  /** Approved by OneJur, where the firm leaves the decision court_system to it (TB-113). */
  system_alone: boolean;
  system_refused_reason: string | null;
  system_name: string | null;
  /** Who named the system: OneJur, or a person of the firm in its place (TB-A04). */
  system_by: "platform" | "person" | null;
  /** The systems of the lawsuit's court a person may name, each by the court's name for it. */
  systems: { system: string; name: string | null }[];
  unit_by: "platform" | "person" | null;
  class_name: string | null;
  class_by: "platform" | "person" | null;
  class_confirmed_at: string | null;
  area_case: boolean;
  claimants: {
    party_id: string;
    name: string;
    reason: string;
    priority: boolean;
    claim_cents: number | null;
    free_justice: boolean;
  }[];
  lawyers: { user_id: string; name: string; registrations: string[] }[];
}

export interface CaseLawsuits {
  can_edit: boolean;
  lawsuits: LawsuitRecord[];
  courts: { acronym: string; name: string }[];
  may_sign: { user_id: string; name: string }[];
}

export async function readCaseLawsuits(claims: Claims, id: string): Promise<CaseLawsuits | null> {
  const { results } = await read(
    claims,
    (tx) => [tx<{ v: CaseLawsuits | null }[]>`select api.case_lawsuits(${id}::uuid) as v`] as const,
  );
  return results[0][0]?.v ?? null;
}

/** A piece of a case (IA-050), with its current version. */
export interface CasePiece {
  id: string;
  lawsuit_id: string;
  kind: string;
  status: "writing" | "review" | "approved" | "issued" | "failed" | "discarded" | "receiving";
  model_ref: string | null;
  discarded_reason: string | null;
  discarded_by: string | null;
  asked_client?: boolean;
  version: number;
  revise_note: string | null;
  failure: string | null;
  approved_version: number | null;
  approved_at: string | null;
  approved_by: string | null;
  approved_alone: boolean;
  issue_missing: string[] | null;
  file_id: string | null;
  file: { name: string; bucket: string; path: string; pages?: number | null } | null;
  /** The file a lawyer sent ready, by its name and pages, while it is kept (a day after it is made the petition). */
  source?: { name: string; pages: number | null } | null;
  issued_at: string | null;
  updated_at: string;
  /** The petition a lawyer sent ready (2026-12-17): when and by whom; and whether its lawsuit still takes another. */
  sent_at: string | null;
  sent_by: string | null;
  may_send: boolean;
  /** The proofs and documents a lawyer attached to the piece's lawsuit, in their order (2026-12-17). */
  attachments: LawsuitAttachment[];
  /** The facts of the petition for the client to check (IA-044). */
  facts: {
    status: "writing" | "ready" | "confirmed" | "corrected" | "waived" | "failed";
    version: number;
    body: string | null;
    client_note: string | null;
    answered_at: string | null;
    ready_at: string | null;
    waived_reason: string | null;
    waived_by: string | null;
  } | null;
  /** The firm's pieces most like this one in other cases. */
  alike?: PieceAlike[];
  current: {
    number: number;
    body: string;
    author: "onejur" | "person";
    note: string | null;
    notes: string[];
    reading: {
      blockers: string[];
      citations: { key: string; label: string; times: number; covered: boolean; gap: string | null }[];
      gaps: { mark: string; label: string; times: number }[];
      personMarks: string[];
      unknownMarks: string[];
      unwritable?: string[];
    };
    hash: string;
    assumed: { keys: string[]; at: string; by: string | null } | null;
    created_at: string;
    created_by: string | null;
  } | null;
}

export interface CasePieces {
  can_write: boolean;
  pieces: CasePiece[];
  unstarted: {
    lawsuit_id: string;
    confirmed: boolean;
    opponent: boolean;
    may_send: boolean;
    attachments: LawsuitAttachment[];
  }[];
}

export async function readCasePieces(claims: Claims, id: string): Promise<CasePieces | null> {
  const { results } = await read(
    claims,
    (tx) =>
      [
        tx<{ v: CasePieces | null }[]>`select api.case_pieces(${id}::uuid) as v`,
        // The firm's pieces most like each one of the case, in its other cases (IA-035).
        tx<{ id: string; alike: PieceAlike[] }[]>`
          select p.id, api.piece_alike(p.id) as alike from lawsuits.pieces p where p.case_id = ${id}::uuid`,
      ] as const,
  );
  const view = results[0][0]?.v ?? null;
  if (!view) return null;
  const alike = new Map(results[1].map((row) => [row.id, row.alike]));
  return { ...view, pieces: view.pieces.map((piece) => ({ ...piece, alike: alike.get(piece.id) ?? [] })) };
}

/** A proof or a document a lawyer attached to a lawsuit, with the state of its file. */
export interface LawsuitAttachment {
  id: string;
  label: string;
  state: "reserved" | "stored" | "rejected";
  pages: number | null;
  mime: string;
  reason: string | null;
  name: string;
  bucket: string;
  path: string;
  /** The upload was reserved and its time ran out before it finished: it is sent again. */
  lapsed?: boolean;
  /** What the file's bytes repeat, which the filing package leaves out: null for a file of its own. */
  repeats?:
    { what: "petition" | "power" } | { what: "document"; kind: string } | { what: "attachment"; label: string } | null;
}

/** A piece of another case of the firm like this one, by how much (IA-035). */
export interface PieceAlike {
  piece: string;
  case_id: string;
  case_number: number;
  percent: number;
}

export interface DjenLawsuit {
  cnj: string;
  court: string;
  publications: number;
  first_on: string;
  last_on: string;
  unit: string | null;
  class_name: string | null;
  active: string[];
  passive: string[];
}

/** The lawsuits the DJEN already shows of the firm that no case has (parity TB-033), to complete and import. */
export async function readDjenLawsuits(
  claims: Claims,
): Promise<{ viewer: Viewer; seen: { count: number; rows: DjenLawsuit[] } | null }> {
  const { viewer, results } = await read(
    claims,
    (tx) => [tx<{ v: { count: number; rows: DjenLawsuit[] } | null }[]>`select api.firm_djen_lawsuits() as v`] as const,
  );
  return { viewer, seen: results[0][0]?.v ?? null };
}
