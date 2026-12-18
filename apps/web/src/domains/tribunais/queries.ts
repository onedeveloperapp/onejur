// What the screens of the publications and the deadlines read (parity TB-031, TB-032, TB-046), each in one read: the
// rows api shapes, never a table (a publication's whole text and OneJur's reading reach a screen only as api cuts them).
import { courtExcerpt } from "@onejur/rules/publicacao";
import { asServer, operatorRead, read, type Claims, type Viewer } from "../../infra/db.ts";
import { filingSheetOf, type FilingSheetData } from "./views/filing-sheet.ts";
import { t as words } from "./views/words.ts";

export type PublicationCategory = "prazo" | "audiencia" | "decisao" | "pagamento" | "ciencia" | "outro";

export interface PublicationRow {
  judgment_asked: boolean;
  judgment: boolean | null;
  id: string;
  court: string;
  cnj: string | null;
  available_on: string;
  kind: string;
  document_type: string | null;
  unit: string | null;
  origin: "oab" | "history" | "test";
  active: boolean;
  cancel_reason: string | null;
  head: string;
  tail: string | null;
  length: number;
  category: PublicationCategory | null;
  triaged_by: "platform" | "person" | null;
  urgent: boolean;
  read_status: "waiting" | "reading" | "read" | "failed" | "none";
  ack_owed: boolean;
  ack_mine: boolean;
  acked_at: string | null;
  acked_mine: boolean;
  case_id: string | null;
  case_number: number | null;
  lawsuit_id: string | null;
  summary: string | null;
  suggested: PublicationCategory | null;
  action: string | null;
  action_reason: string | null;
  deadline_read: {
    accepted: { days: number; counting: string; act: string | null } | null;
    code: string | null;
  } | null;
  deadline_settled: boolean;
  has_hearing: boolean;
  /** What OneJur read of the hearing a hearing publication sets, and why it did not take it when it did not. */
  hearing_read: {
    accepted: { day?: string; time?: string; kind?: string; mode?: string; place?: string; link?: string } | null;
    code: string | null;
  } | null;
  deadlines: { id: string; title: string; status: DeadlineStatus; day: string | null }[];
}

export interface DjenReading {
  registration: string;
  uf: string;
  number: string;
  person: string | null;
  through: string | null;
  last_at: string | null;
  last_code: string | null;
  failed: boolean;
  left_out: number;
  next_at: string;
}

export type PublicationView = "triar" | "lendo" | "ciencia" | "sem_prazo" | "triadas" | "canceladas" | "todas";

export interface FirmPublications {
  view: PublicationView;
  counts: Record<"triar" | "lendo" | "ciencia" | "ciencia_minha" | "sem_prazo" | "triadas" | "canceladas", number>;
  items: PublicationRow[];
  reading: DjenReading[];
  can_triage: boolean;
}

export type DeadlineStatus = "counting" | "to_confirm" | "open" | "review" | "done" | "cancelled";

export interface DeadlineRow {
  id: string;
  title: string;
  act: string | null;
  days: number;
  counting: "business" | "calendar";
  trigger: "publication" | "day";
  start_on: string;
  portal_on: string | null;
  status: DeadlineStatus;
  origin: string;
  due_on: string | null;
  internal_on: string | null;
  day: string | null;
  confirmed_on: string | null;
  confirmed_alone: boolean;
  confirm_reason: string | null;
  confirmed_by: string | null;
  review_reason: string | null;
  count_failure: string | null;
  rule: string | null;
  assumptions: { code: string; years?: number[]; day?: string; label?: string }[];
  skipped: { from: string; to: string; reason: string; label: string }[];
  moved: { from: string; to: string; reason: string; label: string } | null;
  published_on: string | null;
  case_id: string;
  case_number: number | null;
  lawsuit_id: string;
  cnj: string | null;
  court: string | null;
  publication_id: string | null;
  done_at: string | null;
  done_reason: string | null;
}

export type DeadlineView = "confirmar" | "proximos" | "vencidos" | "rever" | "contando" | "concluidos";

export interface FirmDeadlines {
  view: DeadlineView;
  today: string;
  counts: Record<DeadlineView, number>;
  items: DeadlineRow[];
  can_confirm: boolean;
  can_write: boolean;
}

export interface DeadlineAct {
  slug: string;
  name: string;
  days: number;
  counting: "business" | "calendar";
  kinds: string[];
}

export interface HearingBrief {
  resumo?: string;
  pontos_fortes?: { ponto: string; prova: string }[];
  alegacoes_da_re?: { alegacao: string; resposta: string; prova: string }[];
  perguntas_ao_cliente?: { pergunta: string; resposta_pelo_caso: string }[];
  perguntas_do_advogado?: string[];
  pontos_de_atencao?: { ponto: string; como_tratar: string }[];
  acordo?: string;
}

export interface HearingRow {
  brief: { state: "written" | "failed"; output: HearingBrief | null; written_at: string } | null;
  id: string;
  lawsuit_id: string;
  kind: "conciliacao" | "instrucao" | "una" | "outra";
  starts_at: string;
  zone: string;
  day: string;
  time: string;
  mode: "presencial" | "videoconferencia" | "hibrida";
  place: string | null;
  link: string | null;
  origin: "publication" | "person";
  status: "scheduled" | "held" | "cancelled";
  past: boolean;
  attendee_alone: boolean;
  attendee: string | null;
  attendee_user: string | null;
  attendee_contact: string | null;
  result: "acordo" | "sem_acordo" | "instrucao" | "sentenca" | "outro" | null;
  result_note: string | null;
  settlement_cents: number | null;
  settlement_due_on: string | null;
  cancel_reason: string | null;
  /** Why a notice of it owed to the client cannot reach them now (`private.notice_blocker`), or null. */
  unnotified?: string | null;
}

export interface SessionRow {
  id: string;
  body: string;
  session_kind: "virtual" | "presencial";
  session_on: string;
  session_hour: string | null;
  pauta_on: string | null;
  limit_on: string | null;
  limit_hour: string | null;
  limit_basis: string | null;
  limit_failure: string | null;
  oral: "pending" | "registered" | "declined";
  origin: "publication" | "person";
}

export interface FilingRow {
  lawsuit_id: string;
  court: string;
  kind: string | null;
  status: "planned" | "filed" | "closed";
  cnj: string | null;
  filed_on: string | null;
  confirmed: boolean;
  piece_issued: boolean;
  package: {
    id: string;
    status: "building" | "built" | "failed" | "cancelled";
    system: string | null;
    holds: string[];
    checked: boolean;
    failure: string | null;
    problems: { key: string; code: string; label?: string }[];
    built_at: string | null;
    requested_alone: boolean;
    sign_waits: boolean;
    sign_asked: boolean;
    contact_asked: boolean;
    i_sign: boolean;
    items: {
      position: number;
      name: string;
      label: string;
      kind: string;
      bytes: number;
      file_id: string | null;
      signed: boolean;
    }[];
  } | null;
  facts: {
    id: string;
    kind: string;
    result: string | null;
    cents: number | null;
    release: string | null;
    words: string | null;
    per_claimant: boolean;
    claims: {
      claim: string;
      result: "concedido" | "negado";
      cents: number | null;
      perClaimant: boolean;
      shares?: { cents: number; to: string | null; from: string | null }[];
    }[];
    status: "kept" | "to_confirm" | "corrected";
    by_platform: boolean;
    corrected_reason: string | null;
    at: string;
  }[];
  receipt: { number: string; filed_on: string; file_id: string | null; before: boolean } | null;
  /** The newest filing of its package, with the batch it went in: whose turn it is as the batch goes. */
  sending?: {
    id: string;
    state: "reserved" | "sending" | "unknown" | "filed" | "refused" | "failed" | "unavailable" | "released";
    channel: string;
    at: string;
    /** OneJur stopped on the court's summary, before sending, and waits for the lawyer to confirm. */
    held: boolean;
    summary_file: string | null;
    batch: string | null;
    batch_status: "approved" | "running" | "waiting" | "done" | "stopped" | null;
    turn: "lawyer" | "court" | "platform" | null;
    waiting_for: "code" | "confirmation" | null;
    code_kind: "app" | "email" | null;
    stopped_reason: string | null;
    lawyer: string | null;
    /** Whether the batch (or the filing) is the reader's. */
    mine: boolean;
  } | null;
  history: { state: "asked" | "read" | "failed" | null; read_at: string | null; count: number | null };
  mine: boolean;
  system_key: "projudi" | "eproc" | "pje" | "esaj" | "outro" | null;
  my_way: "browser" | "extension" | "hand" | "test_court" | "mni";
  screen_ways: ("browser" | "extension")[];
  /** A screen OneJur registered by itself, its ways waiting for the court's rules to be read (2026-12-18). */
  screen_reading: boolean;
  firm_ways: ("browser" | "extension" | "hand")[];
  amount: {
    total: number;
    deposited: number;
    short: number;
    fine: number;
    step: "levantamento" | "complementacao" | "cumprimento" | "aguardar";
    until: string;
    missing: number;
  } | null;
  paths: {
    id: string;
    stage: "sentenca" | "acordao";
    options: {
      option: string;
      grounds: string[];
      costs: { preparo: boolean; fees: { min: number; max: number; base: string } | null; suspended: boolean } | null;
    }[];
    recommended: string | null;
    decided: string | null;
    decided_at: string | null;
  } | null;
  course: {
    last_ok_at: string | null;
    failure: string | null;
    secret: boolean;
    found: boolean | null;
    status: string | null;
    asked: boolean;
    unseen: number;
    movements: { id: string; at: string; title: string; detail: string | null; seen: boolean }[];
  } | null;
}

/** A filing term in force (protocolo-escritorio or protocolo-advogado), or null while none is published. */
export interface FilingTerm {
  version: number;
  title: string;
  body: string;
}

export interface CaseCourt {
  today: string;
  /** The lawyer's filing term in force, folded beside the risk where the reader turns an automated way on. */
  filing_terms: FilingTerm | null;
  closed_by_platform: string | null;
  filing: FilingRow[];
  hearings: HearingRow[];
  sessions: SessionRow[];
  team: { id: string; name: string | null }[];
  contacts: { id: string; name: string }[];
  lawsuits: { id: string; cnj: string; court: string; kind: string | null }[];
  publications: PublicationRow[];
  deadlines: DeadlineRow[];
  acts: DeadlineAct[];
  can_triage: boolean;
  can_confirm: boolean;
}

/**
 * The court's words of a publication as a person reads them (ONE's /publicacoes: plain text, never markup): api gives
 * them as the gazette wrote them, marks and entities included, and the list shows their start and end read as words,
 * where a link leads beside its words and struck words said struck. Every screen that lists publications reads them
 * through here, the case's card too.
 */
export function shownPublication(row: PublicationRow): PublicationRow {
  const excerpt = courtExcerpt(row.head, row.tail, {
    struck: (struck) => words("publication.struck", { words: struck }),
  });
  return { ...row, head: excerpt.head, tail: excerpt.tail };
}

/** How many publications a page reads at most (api.firm_publications caps it at 200). */
export const PUBLICATIONS_MOST = 200;

export async function readFirmPublications(
  claims: Claims,
  view: PublicationView,
  search: string | null,
  limit = 50,
): Promise<{ viewer: Viewer; publications: FirmPublications | null }> {
  const { viewer, results } = await read(
    claims,
    (tx) =>
      [tx<{ v: FirmPublications | null }[]>`select api.firm_publications(${view}, ${search}, ${limit}) as v`] as const,
  );
  const publications = results[0][0]?.v ?? null;
  return {
    viewer,
    publications: publications ? { ...publications, items: publications.items.map(shownPublication) } : null,
  };
}

/** How many deadlines a page reads at most (api.firm_deadlines caps it at 300). */
export const DEADLINES_MOST = 300;

export async function readFirmDeadlines(
  claims: Claims,
  view: DeadlineView,
  limit = 100,
): Promise<{ viewer: Viewer; deadlines: FirmDeadlines | null }> {
  const { viewer, results } = await read(
    claims,
    (tx) => [tx<{ v: FirmDeadlines | null }[]>`select api.firm_deadlines(${view}, ${limit}) as v`] as const,
  );
  return { viewer, deadlines: results[0][0]?.v ?? null };
}

export async function readCaseCourt(claims: Claims, caseId: string): Promise<CaseCourt | null> {
  const { results } = await read(
    claims,
    (tx) => [tx<{ v: CaseCourt | null }[]>`select api.case_court(${caseId}::uuid) as v`] as const,
  );
  const court = results[0][0]?.v ?? null;
  return court ? { ...court, publications: court.publications.map(shownPublication) } : null;
}

export interface QueueSystem {
  court: string;
  system: "projudi" | "eproc" | "pje" | "esaj" | "outro";
  name: string | null;
  signed: boolean;
  screen_ways: ("browser" | "extension")[];
  /** A screen OneJur registered by itself, its ways waiting for the court's rules to be read (2026-12-18). */
  screen_reading: boolean;
  my_way: "browser" | "extension" | "hand" | "test_court" | "mni";
  chosen: boolean;
  /** OneJur still learns this screen by the reader's way: the first filing stops at the court's summary. */
  learning: boolean;
  login: {
    connection: string;
    status: "pending" | "connected" | "error" | "expired";
    since: string;
    check: "verified" | "refused" | "blocked" | null;
    checked_at: string | null;
  } | null;
  ready: number;
  building: number;
  held: number;
  none: number;
  sending: number;
  /** Filed by the court's answer, the receipt still to come. */
  receipt: number;
  mine: {
    package: string;
    lawsuit: string;
    case_id: string;
    case_number: number | null;
    client: string | null;
    files: number;
  }[];
}

export interface QueueBatch {
  id: string;
  system_key: string;
  way: "browser" | "extension" | "test_court" | "mni";
  status: "approved" | "running" | "waiting" | "done" | "stopped";
  turn: "lawyer" | "court" | "platform" | null;
  stopped_reason: string | null;
  approved_at: string;
  ended_at: string | null;
  lawyer: string | null;
  mine: boolean;
  count: number;
  filed: number;
  waiting_for: "code" | "confirmation" | null;
  code_kind: "app" | "email" | null;
  asked_at: string | null;
  held: { id: string; summary_file: string | null; held_at: string; case_number: number | null }[];
}

export interface QueueUnknown {
  id: string;
  lawsuit: string;
  court: string;
  case_id: string;
  case_number: number | null;
  sending_at: string | null;
  mine: boolean;
}

export interface FilingQueue {
  test_firm: boolean;
  my_cpf: string | null;
  cloud: { connection: string; status: string; expires_at: string | null; provider: string } | null;
  pscs: { slug: string; name: string }[];
  extension: {
    link: string;
    linked_at: string;
    version: string | null;
    last_seen_at: string | null;
    label: string | null;
  } | null;
  firm_ways: ("browser" | "extension" | "hand")[];
  can_decide: boolean;
  /** The filing terms in force, folded beside the risk where an automated way is turned on. */
  terms: { firm: FilingTerm | null; lawyer: FilingTerm | null };
  /** Planned lawsuits whose court's system no table knows yet: they wait for the platform. */
  unplaced: number;
  systems: QueueSystem[];
  batches: QueueBatch[];
  unknown: QueueUnknown[];
}

export async function readFilingQueue(claims: Claims): Promise<{ viewer: Viewer; queue: FilingQueue | null }> {
  const { viewer, results } = await read(
    claims,
    (tx) => [tx<{ v: FilingQueue | null }[]>`select api.filing_queue() as v`] as const,
  );
  return { viewer, queue: results[0][0]?.v ?? null };
}

/** A court's system a lawyer is asked how they file in (parity TB-110, TB-111), with their court login as a state. */
export interface ProfileSystem {
  /** The key of the choice ("TJGO:projudi"). */
  key: string;
  court: string;
  system: "projudi" | "eproc" | "pje" | "esaj" | "outro";
  name: string;
  screen_ways: ("browser" | "extension")[];
  chosen: "browser" | "extension" | "hand" | null;
  login: QueueSystem["login"];
}

/** How whoever reads files in the courts (docs/PLANO.md 4.3): the setups and the settings read it in one call. */
export interface ProfileCertificate {
  system: "projudi" | "eproc" | "pje" | "esaj" | "outro";
  kind: "a1" | "a3_token" | "a3_card" | "cloud";
  issuer: string | null;
  valid_until: string | null;
  checks: ("access" | "signer" | "validity" | "authenticator")[];
  station_checked_at: string | null;
}

export interface FilingProfile {
  certificates: ProfileCertificate[];
  lawyer: boolean;
  test_firm: boolean;
  can_decide: boolean;
  /** Who decides for the firm said its ways: the fact of the firm's step. */
  firm_decided: boolean;
  firm_ways: ("browser" | "extension" | "hand")[];
  /** The filing terms in force, folded beside the risk where an automated way is turned on. */
  terms: { firm: FilingTerm | null; lawyer: FilingTerm | null };
  /** The person said a way once: the fact of their own step. */
  said: boolean;
  /** Their own way is still owed (core.my_filing): never where no court of theirs has a system OneJur files on. */
  owed: boolean;
  systems: ProfileSystem[];
  extension: { link: string; linked_at: string; version: string | null } | null;
  my_cpf: string | null;
  cloud: { status: string; expires_at: string | null; provider: string } | null;
  pscs: { slug: string; name: string }[];
}

/** What OneJur read of the DJEN of each registration for the firm's setup (TB-035): counts and areas only. */
export interface FirmXrayRow {
  uf: string;
  number: string;
  state: "asked" | "read" | "failed";
  lawsuits: number | null;
  areas: { area: string; lawsuits: number; share: number; proposed: boolean }[];
}

export async function readFirmXray(claims: Claims): Promise<FirmXrayRow[]> {
  const { results } = await read(
    claims,
    (tx) => [tx<{ v: FirmXrayRow[] | null }[]>`select api.firm_xray() as v`] as const,
  );
  return results[0][0]?.v ?? [];
}

/** Who goes to a hearing with no account in OneJur, the firm's list (TB-050, TB-111). */
export interface HearingContact {
  id: string;
  name: string;
  phone: string;
  goes: number;
  next_at: string | null;
}

/** The firm's list of who goes to a hearing with no account; null for who does not look after the hearings. */
export async function readHearingContacts(claims: Claims): Promise<HearingContact[] | null> {
  const { results } = await read(
    claims,
    (tx) => [tx<{ v: HearingContact[] | null }[]>`select api.hearing_contacts() as v`] as const,
  );
  return results[0][0]?.v ?? null;
}

export async function readFilingProfile(claims: Claims): Promise<{ viewer: Viewer; profile: FilingProfile | null }> {
  const { viewer, results } = await read(
    claims,
    (tx) => [tx<{ v: FilingProfile | null }[]>`select api.filing_profile() as v`] as const,
  );
  return { viewer, profile: results[0][0]?.v ?? null };
}

/** A court whose channel is open to OneJur, and the firm's credential there (D53): never a secret. */
export interface MniChannel {
  court: string;
  system: CourtSystemName;
  confirmed: boolean;
  connection: {
    id: string;
    status: "connected" | "error" | "expired";
    kind: "password" | "certificate" | null;
    holder: string | null;
    cnpj: string | null;
    expires_at: string | null;
    connected_at: string | null;
    last_used_at: string | null;
  } | null;
}

/** The courts whose channel is open, with the firm's credential at each, and whether this person manages it. */
export async function readMniChannels(
  claims: Claims,
): Promise<{ viewer: Viewer; channels: { manages: boolean; channels: MniChannel[] } | null }> {
  const { viewer, results } = await read(
    claims,
    (tx) => [tx<{ v: { manages: boolean; channels: MniChannel[] } | null }[]>`select api.mni_channels() as v`] as const,
  );
  return { viewer, channels: results[0][0]?.v ?? null };
}

export interface TestCourtView {
  found: boolean;
  firm?: string;
  waiting?: {
    submission: string;
    lawsuit: string;
    court: string;
    kind: string | null;
    comarca: string | null;
    case_number: number | null;
    files: number;
  }[];
  lawsuits?: {
    lawsuit: string;
    cnj: string;
    court: string;
    kind: string | null;
    comarca: string | null;
    case_number: number | null;
    done: string[];
    hearing_at: string | null;
  }[];
}

/** What the test court's page shows by its link (TB-105); a token that opens nothing shows nothing. */
export async function readTestCourt(token: string): Promise<TestCourtView> {
  if (!/^[A-Za-z0-9_-]{20,64}$/u.test(token)) return { found: false };
  const [row] = await asServer((tx) => tx<{ v: TestCourtView }[]>`select test.court_view(${token}) as v`);
  return row?.v ?? { found: false };
}

/** The files of a filing package to download whole (TB-072), or null for one the reader cannot see. */
export async function readPackageFiles(
  claims: Claims,
  pkg: string,
): Promise<{ case_number: number | null; files: { name: string; bucket: string; path: string }[] } | null> {
  const { results } = await read(
    claims,
    (tx) =>
      [
        tx<{ v: { case_number: number | null; files: { name: string; bucket: string; path: string }[] } | null }[]>`
          select api.package_files(${pkg}::uuid) as v`,
      ] as const,
  );
  return results[0][0]?.v ?? null;
}

export interface FirmCalendar {
  state: "ok" | "lost" | null;
  connected_at: string | null;
  lost_reason: string | null;
  can_manage: boolean;
}

/** The firm's Google calendar as its card shows it (TB-055). */
export async function readFirmCalendar(claims: Claims): Promise<FirmCalendar | null> {
  const { results } = await read(
    claims,
    (tx) => [tx<{ v: FirmCalendar | null }[]>`select api.firm_calendar() as v`] as const,
  );
  return results[0][0]?.v ?? null;
}

/**
 * The sheet of who files a package by hand (TB-080), read and shaped for its guide; null for a package not ready to
 * file, or of another firm. A reader who does not work the firm's lawsuits is refused by the database (`not_allowed`).
 */
export async function readPackageSheet(claims: Claims, packageId: string): Promise<FilingSheetData | null> {
  const { results } = await read(
    claims,
    (tx) => [tx<{ v: unknown }[]>`select api.package_sheet(${packageId}::uuid) as v`] as const,
  );
  return filingSheetOf(results[0][0]?.v ?? null);
}

// ---------- The courts' console of the operator (parity TB-108, TB-109, TB-015a) ----------

export type CourtSystemName = "projudi" | "eproc" | "pje" | "esaj" | "outro";
export type ScreenWay = "browser" | "extension";

/** A year of a court's forensic calendar: when it was checked against the court's act, and how many days it holds. */
export interface ConsoleCalendarYear {
  year: number;
  checked_on: string | null;
  days: number;
}

/** A state court as the console reads it: its calendar years, its systems, the DJEN's last look and its signals. */
export interface ConsoleCourt {
  court: string;
  uf: string;
  years: ConsoleCalendarYear[];
  systems: { kind: "juizado" | "comum"; system: CourtSystemName; confirmed: boolean }[];
  probe: {
    at: string;
    ok: boolean;
    ms: number | null;
    items: number | null;
    without_text: number | null;
    systems: Record<string, Record<string, number>>;
    failure: string | null;
  } | null;
  /** The links of a kind that point mostly to another system than the one configured. */
  signals: { kind: string; seen: string; configured: string }[];
}

export interface ConsoleScreenMap {
  id: string;
  version: number;
  status: "learning" | "trusted" | "retired";
  steps: number;
  learned_at: string;
  trusted_at: string | null;
}

/**
 * A court screen OneJur files on, with the ways it allows, the rule read and the paths it learned there; the ones OneJur
 * registered by itself come first, their rules still to read.
 */
export interface ConsoleScreen {
  key: string;
  court: string;
  system: CourtSystemName;
  name: string;
  host: string;
  login_kind: "password_app" | "password_email" | "certificate";
  ways: ScreenWay[];
  asks_contact: boolean;
  rule_note: string | null;
  rule_read_on: string | null;
  /** When OneJur registered it by itself on identifying it in a lawsuit, until an operator saves it (2026-12-18). */
  found_at: string | null;
  maps: ConsoleScreenMap[];
}

/**
 * A court's channel for machines, the MNI (D53), as the operator keeps it: its addresses, whether it is open to OneJur
 * and homologated, the court's codes, and how many firms gave it a credential (a count, never a firm).
 */
export interface ConsoleChannel {
  court: string;
  system: CourtSystemName;
  endpoint: string | null;
  homologation_endpoint: string | null;
  version: string | null;
  enabled: boolean;
  confirmed: boolean;
  fixed_ip: boolean;
  codes: Record<string, unknown>;
  note: string | null;
  updated_at: string | null;
  firms: number;
}

/** A court with lawsuits in course and a year of its calendar nobody checked (TB-A05), with the lawsuits counted. */
export interface CalendarOwed {
  court: string;
  year: number;
  lawsuits: number;
}

/** The whole console, in counts where it reads the firms (never a firm's content). */
export interface CourtsConsole {
  courts: ConsoleCourt[];
  owed: CalendarOwed[];
  screens: ConsoleScreen[];
  channels: ConsoleChannel[];
  watch: { looks_day: number; failed_day: number; down: boolean };
  capture: {
    registrations: number;
    never_read: number;
    late: number;
    failing: Record<string, number>;
    oldest: string | null;
    publications_day: number;
  };
  course: { lawsuits: number; read_week: number; failing: number; no_source: number };
}

export type CalendarDayKind = "closed" | "partial" | "suspended";

export interface CalendarDayRow {
  id: string;
  day: string;
  kind: CalendarDayKind;
  label: string;
  comarcas: string[];
}

/** A court's calendar in a year: the year's check (null before it was checked) and its days. */
export interface CourtCalendar {
  year: { checked_on: string | null; source_url: string | null; note: string | null } | null;
  days: CalendarDayRow[];
}

/** The courts' console, for the operator; a person of a firm is refused by admin. */
export async function readCourtsConsole(claims: Claims): Promise<{ viewer: Viewer; console: CourtsConsole | null }> {
  const { viewer, results } = await operatorRead(
    claims,
    (tx) => [tx<{ v: CourtsConsole | null }[]>`select admin.courts_console() as v`] as const,
  );
  return { viewer, console: results[0][0]?.v ?? null };
}

/**
 * A court's calendar in a year, for the operator, with the state courts and their years for the page's choice and the
 * calendars owed, in one transaction.
 */
export async function readCalendarDays(
  claims: Claims,
  court: string,
  year: number,
): Promise<{
  viewer: Viewer;
  calendar: CourtCalendar | null;
  courts: Pick<ConsoleCourt, "court" | "uf" | "years">[];
  owed: CalendarOwed[];
}> {
  const { viewer, results } = await operatorRead(
    claims,
    (tx) =>
      [
        tx<{ v: CourtCalendar | null }[]>`select admin.calendar_days(${court}, ${year}::int) as v`,
        tx<{ courts: Pick<ConsoleCourt, "court" | "uf" | "years">[] | null; owed: CalendarOwed[] | null }[]>`
          select (select jsonb_agg(jsonb_build_object('court', c ->> 'court', 'uf', c ->> 'uf', 'years', c -> 'years')
                                   order by c ->> 'court')
                  from jsonb_array_elements(x.v -> 'courts') c) as courts,
                 x.v -> 'owed' as owed
          from (select admin.courts_console() as v) x`,
      ] as const,
  );
  const read = results[1][0];
  return { viewer, calendar: results[0][0]?.v ?? null, courts: read?.courts ?? [], owed: read?.owed ?? [] };
}
