// Every read of the identity domain (docs/PLANO.md 5.1): the invitation a link opens, read by the server's own role
// before anyone signs in, and the invitations addressed to the person, in the one transaction of read().
import type { PaperMeasure } from "@onejur/documents/letterhead";
import { scriptOf, type AreaScript } from "@onejur/rules/area-script";
import {
  examplesOf,
  profileOf,
  type FirmProfile as FirmProfileText,
  type ProfileExample,
} from "@onejur/rules/personality";
import { asServer, read, type Claims, type Viewer } from "../../infra/db.ts";

export type FirmFunction = "socio" | "advogado" | "controladoria" | "atendimento";
export type FirmRole = "owner" | "admin" | "member";

export interface InvitationPreview {
  invitation_id: string;
  kind: "found" | "join";
  state: "open" | "used" | "revoked" | "expired";
  /** The invited address: for the server only (the sign-up), masked before any page. */
  email: string;
  firm_name: string | null;
  inviter_name: string | null;
  role: FirmRole;
  firm_function: FirmFunction | null;
  expires_at: Date;
}

/** The invitation a token opens, or null when it opens none. */
export async function readInvitation(token: string): Promise<InvitationPreview | null> {
  if (!/^[A-Za-z0-9_-]{16,64}$/u.test(token)) return null;
  const rows = await asServer((tx) => tx<InvitationPreview[]>`select * from api.invitation_preview(${token})`);
  return rows[0] ?? null;
}

export interface MyInvitation {
  id: string;
  kind: "found" | "join";
  firm_name: string | null;
  inviter_name: string | null;
  role: FirmRole;
  firm_function: FirmFunction | null;
  expires_at: Date;
}

/** The open invitations addressed to the person's confirmed e-mail, with who reads. */
export async function readMyInvitations(claims: Claims): Promise<{ viewer: Viewer; invitations: MyInvitation[] }> {
  const { viewer, results } = await read(
    claims,
    (tx) => [tx<MyInvitation[]>`select * from api.my_invitations()`] as const,
  );
  return { viewer, invitations: results[0] };
}

/** Who reads, alone: the pages of the door ask it to know where the person stands. */
export async function readViewer(claims: Claims): Promise<Viewer> {
  const { viewer } = await read(claims, () => [] as const);
  return viewer;
}

export interface TeamPerson {
  user_id: string;
  display_name: string | null;
  email: string | null;
  role: FirmRole;
  firm_function: FirmFunction;
  joined_at: Date;
  is_me: boolean;
  /** Whether they have a registration at the bar. */
  registered: boolean;
  /** The states of their registrations at the bar. */
  bar_ufs: string[];
  /** Whether they sign what OneJur prepares for the firm (core.firm_signers). */
  signs: boolean;
  /** Their photo, once kept. */
  photo_file_id: string | null;
}

export interface TeamInvitation {
  invitation_id: string;
  email: string;
  role: FirmRole;
  firm_function: FirmFunction | null;
  inviter_name: string | null;
  created_at: Date;
  expires_at: Date;
}

export interface Seats {
  members: number;
  invitations: number;
  /** The most people and open invitations the plan allows, or null when it sets none. */
  seats_max: number | null;
  plan_name: string;
}

/** The firm's people, its open invitations (empty but for who manages it) and its seats, in one transaction. */
export async function readTeam(
  claims: Claims,
): Promise<{ viewer: Viewer; people: TeamPerson[]; invitations: TeamInvitation[]; seats: Seats | null }> {
  const { viewer, results } = await read(
    claims,
    (tx) =>
      [
        tx<TeamPerson[]>`select * from api.my_team()`,
        tx<TeamInvitation[]>`select * from api.team_invitations()`,
        tx<Seats[]>`select * from api.my_seats()`,
      ] as const,
  );
  const [people, invitations, seats] = results;
  return { viewer, people, invitations, seats: seats[0] ?? null };
}

export interface MyProfile {
  display_name: string | null;
  /** As the database keeps it: 55, the area code, the 9 and eight digits. */
  whatsapp: string | null;
  time_zone: string;
  news_by_email: boolean;
  /** Whether the urgent lines of their bell reach their WhatsApp too, from the platform's number (2026-12-15). */
  team_whatsapp: boolean;
  /** The photo of the person in the firm, with the state of its file. */
  photo_file_id: string | null;
  photo_state: "reserved" | "stored" | "rejected" | null;
  photo_reason: string | null;
  /** The address they sign in with, and the one they asked to change to, not confirmed yet. */
  email: string | null;
  email_pending: string | null;
}

/** What "Perfil" shows of the person (parity ID-039). */
export async function readProfile(claims: Claims): Promise<{ viewer: Viewer; profile: MyProfile | null }> {
  const { viewer, results } = await read(claims, (tx) => [tx<MyProfile[]>`select * from api.my_profile()`] as const);
  return { viewer, profile: results[0][0] ?? null };
}

export interface BarRegistration {
  id: string;
  uf: string;
  number: string;
  kind: "principal" | "suplementar";
}

/** What "Atuação profissional" shows (parity ID-020, ID-041): the person's registrations at the bar. */
export async function readPractice(claims: Claims): Promise<{ viewer: Viewer; registrations: BarRegistration[] }> {
  const { viewer, results } = await read(
    claims,
    (tx) => [tx<BarRegistration[]>`select * from api.my_bar_registrations()`] as const,
  );
  return { viewer, registrations: results[0] };
}

export interface FirmProfile {
  name: string;
  postal_code: string | null;
  street: string | null;
  number: string | null;
  complement: string | null;
  district: string | null;
  city: string | null;
  uf: string | null;
  email: string | null;
  society_uf: string | null;
  society_number: string | null;
  cnpj: string | null;
  phone: string | null;
  /** What OneJur read of it in the firm's papers and nobody confirmed yet (ID-023), and from which. */
  read_fields: string[] | null;
  read_source: "letterhead" | "document" | null;
  can_edit: boolean;
}

/** What "Dados do escritório" shows (parity ID-021 to ID-023, ID-042). */
export async function readFirmProfile(claims: Claims): Promise<{
  viewer: Viewer;
  firm: FirmProfile | null;
  brand: FirmBrand | null;
  letterhead: FirmLetterhead | null;
  testData: TestData | null;
}> {
  const { viewer, results } = await read(
    claims,
    (tx) =>
      [
        tx<FirmProfile[]>`select * from api.firm_profile_view()`,
        tx<FirmBrand[]>`select * from api.firm_brand_view()`,
        tx<FirmLetterhead[]>`select * from api.firm_letterhead_view()`,
        tx<TestData[]>`select * from api.test_data_view()`,
      ] as const,
  );
  return {
    viewer,
    firm: results[0][0] ?? null,
    brand: results[1][0] ?? null,
    letterhead: results[2][0] ?? null,
    testData: results[3][0] ?? null,
  };
}

/** A test firm's work a test would erase (parity ID-046): whether it is one, who decides, the counts by topic. */
export interface TestData {
  is_test: boolean;
  decides: boolean;
  counts: Record<string, number | string>;
}

/** The firm's letterhead alone: what the page of example writes over (parity ID-033). */
export async function readFirmLetterhead(
  claims: Claims,
): Promise<{ viewer: Viewer; letterhead: FirmLetterhead | null }> {
  const { viewer, results } = await read(
    claims,
    (tx) => [tx<FirmLetterhead[]>`select * from api.firm_letterhead_view()`] as const,
  );
  return { viewer, letterhead: viewer.ok ? (results[0][0] ?? null) : null };
}

/** The firm's letterhead as its card reads it (parity ID-033, IA-062); every column null while the firm has none. */
export interface FirmLetterhead {
  source_file_id: string | null;
  source_name: string | null;
  source_mime: string | null;
  /** The measure of the file the firm sent: reserved while it runs, stored, or rejected. */
  source_state: "reserved" | "stored" | "rejected" | null;
  /** Where OneJur's copy of the paper stands. */
  state: "converting" | "ready" | "failed" | null;
  problem: string | null;
  paper_file_id: string | null;
  paper: {
    kind: "pdf" | "word";
    pages: number;
    /** The text of a document was taken out of the paper. */
    stripped: boolean;
    /** The fonts of the letterhead the server wrote in another. */
    missing: string[];
    /** Where a page's text may go, in points: the measure OneJur took of the first page and of the others. */
    first: PaperMeasure;
    rest: PaperMeasure;
  } | null;
  confirmed_at: Date | null;
  can_edit: boolean;
}

/** The firm's brand as its card reads it (parity ID-032). */
export interface FirmBrand {
  logo_file_id: string | null;
  /** reserved while the worker measures it, stored, or rejected with logo_reason. */
  logo_state: "reserved" | "stored" | "rejected" | null;
  logo_reason: string | null;
  logo_width: number | null;
  logo_height: number | null;
  /** The colour OneJur read of the logo by the rule. */
  logo_color: string | null;
  color: string | null;
  color_from: "logo" | "person" | null;
  can_edit: boolean;
}

export interface SupportAccess {
  live: { until: string; granted_at: string; note: string; granted_by: string | null } | null;
  /** The support's open request (parity OP-019), with its reason; never the operator's name. */
  request: { requested_at: string; reason: string } | null;
  manages: boolean;
  max_hours: number;
  visits: {
    id: string;
    person: string | null;
    reason: string;
    started_at: string;
    ended_at: string | null;
    live: boolean;
  }[];
}

/** The support's access as everyone of the firm reads it (parity OP-018): open or not, and the last ten visits. */
export async function readSupportAccess(claims: Claims): Promise<{ viewer: Viewer; access: SupportAccess | null }> {
  const { viewer, results } = await read(
    claims,
    (tx) => [tx<{ access: SupportAccess }[]>`select api.support_access() as access`] as const,
  );
  return { viewer, access: results[0][0]?.access ?? null };
}

export type AccessEntry =
  | {
      kind: "signin";
      at: string;
      ip: string | null;
      agent: string | null;
      /** When that session passed the second factor; null when it never did. */
      factor_at: string | null;
      current: boolean;
    }
  | { kind: "visit"; at: string; ended_at: string | null; live: boolean; reason: string };

export interface AccessTrail {
  page: number;
  size: number;
  more: boolean;
  rows: AccessEntry[];
}

/** The person's own sign-ins and the support's visits to their account (parity ID-014, OP-022), a page of twenty. */
export async function readAccessTrail(
  claims: Claims,
  page: number,
): Promise<{ viewer: Viewer; trail: AccessTrail | null }> {
  const { viewer, results } = await read(
    claims,
    (tx) => [tx<{ trail: AccessTrail }[]>`select api.my_access_trail(${page}) as trail`] as const,
  );
  return { viewer, trail: results[0][0]?.trail ?? null };
}

/** An account of the firm at a vendor, or a lawyer's custody, as "Conexões" shows it: never a token. */
export interface FirmConnection {
  id: string;
  provider: string;
  external_id: string | null;
  label: string;
  status: "pending" | "connected" | "error" | "expired" | "disconnected";
  metadata: Record<string, unknown>;
  expires_at: string | null;
  last_used_at: string | null;
  /** A short code (token_revoked, key_lost), never the vendor's message. */
  last_error: string | null;
  custody: "cloud_signature" | "court_login" | null;
  /** The lawyer of a custody, by name. */
  owner: string | null;
  mine: boolean | null;
  connected_at: string | null;
  disconnected_at: string | null;
  /** Whoever reads may end it: an account, who manages; a custody, its lawyer, a sócio or who manages. */
  can_end: boolean;
}

export interface FirmConnections {
  /** Whoever reads manages the firm account: they see the vendor accounts and may end one. */
  manages: boolean;
  /** The operator keeps the firm's simulators on (the user, 2026-12-16): a stand-in may be connected. */
  stand_ins: boolean;
  connections: FirmConnection[];
}

/** What "Conexões" reads (parity ID-045): one read, api.firm_connections_view. */
export async function readFirmConnections(
  claims: Claims,
): Promise<{ viewer: Viewer; connections: FirmConnections | null }> {
  const { viewer, results } = await read(
    claims,
    (tx) => [tx<{ view: FirmConnections }[]>`select api.firm_connections_view() as view`] as const,
  );
  return { viewer, connections: results[0][0]?.view ?? null };
}

/** A step of the firm's setup that a fact of the database decides (private.setup_owed). */
export type FirmSetupStep =
  "assina" | "escritorio" | "operacao" | "equipe" | "protocolo" | "perfil" | "roteiros" | "assinatura" | "canais";

/** Where the firm's profile stands (ID-035), for the home and the setup. */
export type ProfileState = "writing" | "draft" | "approved" | "failed" | "waits_operation";

/**
 * Where the scripts of the firm's own areas stand (ID-036), for the home and the setup: a draft to check, a writing
 * that failed, OneJur writing one, an own area with none, each with one in force, no own area, or waiting for the
 * profile.
 */
export type ScriptsState = "draft" | "failed" | "writing" | "missing" | "published" | "none" | "waits_profile";

export interface FirmOperation {
  states: string[];
  channels: string[];
  monthly_cases: string | null;
  hours_from: string | null;
  hours_to: string | null;
  saturdays: boolean;
  previous_system: string | null;
  keeps_finance: boolean | null;
  answered_at: string | null;
  works_alone: boolean | null;
  controladoria: boolean | null;
  team_answered_at: string | null;
}

export interface FirmArea {
  id: string;
  law_area: string | null;
  name: string;
  source: "module" | "xray" | "person";
}

export interface LawArea {
  key: string;
  name: string;
  covers: string;
  module: string | null;
}

export interface SetupFacts {
  manages: boolean;
  decides: boolean;
  firm_answered_at: Date | null;
  my_answered_at: Date | null;
  /** When each step of the firm's setup became done. */
  done: Partial<Record<FirmSetupStep, string>>;
  operation: FirmOperation | null;
  areas: FirmArea[];
  law_areas: LawArea[];
  signers: string[];
  areas_max: number | null;
  profile_state: ProfileState;
  scripts_state: ScriptsState;
}

/** A version of the firm's profile, its texts kept within the rules of writing. */
export interface PersonalityVersion {
  id: string;
  version: number;
  profile: FirmProfileText;
  examples: ProfileExample[];
  at: string;
}

/** What the step "Perfil" reads (ID-035). */
export interface Personality {
  draft: PersonalityVersion | null;
  approved: PersonalityVersion | null;
  writing: { status: "waiting" | "failed"; code: string | null; at: string } | null;
  siteUrl: string | null;
  siteRead: boolean;
}

interface PersonalityRow {
  manages: boolean;
  operation_answered: boolean;
  draft: RawVersion | null;
  approved: RawVersion | null;
  writing: Personality["writing"];
  site_url: string | null;
  site_read: boolean;
}

interface RawVersion {
  id: string;
  version: number;
  profile: unknown;
  examples: unknown;
  at: string;
}

function versionOf(raw: RawVersion | null): PersonalityVersion | null {
  const profile = raw ? profileOf(raw.profile) : null;
  if (!raw || !profile) return null;
  return { id: raw.id, version: raw.version, profile, examples: examplesOf(raw.examples), at: raw.at };
}

/** A version of an area's script, kept in the shape of the rules. */
export interface AreaScriptVersion {
  id: string;
  version: number;
  script: AreaScript;
  at: string;
}

/** One own area of the firm on the step "Roteiros" (ID-036): its draft, the version in force and OneJur's writing. */
export interface AreaScripts {
  areaId: string;
  name: string;
  covers: string | null;
  manages: boolean;
  treatment: "voce" | "senhor";
  draft: (AreaScriptVersion & { requestedChange: string | null }) | null;
  published: AreaScriptVersion | null;
  writing: { status: "waiting" | "failed"; code: string | null; at: string } | null;
  /** The papers the firm sent for the script, until the writing reads them. */
  papers: { id: string; name: string }[];
}

interface AreaScriptsRow {
  area_id: string;
  name: string;
  covers: string | null;
  manages: boolean;
  treatment: string | null;
  draft: (RawScript & { requested_change: string | null }) | null;
  published: RawScript | null;
  writing: AreaScripts["writing"];
  papers: AreaScripts["papers"] | null;
}

interface RawScript {
  id: string;
  version: number;
  script: unknown;
  at: string;
}

function scriptVersionOf(raw: RawScript | null): AreaScriptVersion | null {
  const script = raw ? scriptOf(raw.script) : null;
  if (!raw || !script) return null;
  return { id: raw.id, version: raw.version, script, at: raw.at };
}

function areaScriptsOf(row: AreaScriptsRow): AreaScripts {
  const draft = scriptVersionOf(row.draft);
  return {
    areaId: row.area_id,
    name: row.name,
    covers: row.covers,
    manages: row.manages,
    treatment: row.treatment === "senhor" ? "senhor" : "voce",
    draft: draft ? { ...draft, requestedChange: row.draft?.requested_change ?? null } : null,
    published: scriptVersionOf(row.published),
    writing: row.writing,
    papers: row.papers ?? [],
  };
}

function personalityOf(row: PersonalityRow | undefined): Personality | null {
  if (!row) return null;
  return {
    draft: versionOf(row.draft),
    approved: versionOf(row.approved),
    writing: row.writing,
    siteUrl: row.site_url,
    siteRead: row.site_read,
  };
}

/**
 * What the setups read (parity ID-027 to ID-029), in one transaction: their own facts, the person's profile and
 * registrations, the firm's office, its people and open invitations, its seats, its profile and the scripts of its own
 * areas.
 */
export async function readSetup(claims: Claims): Promise<{
  viewer: Viewer;
  facts: SetupFacts | null;
  profile: MyProfile | null;
  registrations: BarRegistration[];
  firm: FirmProfile | null;
  people: TeamPerson[];
  invitations: TeamInvitation[];
  seats: Seats | null;
  personality: Personality | null;
  scripts: AreaScripts[];
  brand: FirmBrand | null;
  letterhead: FirmLetterhead | null;
}> {
  const { viewer, results } = await read(
    claims,
    (tx) =>
      [
        tx<SetupFacts[]>`select * from api.setup_view()`,
        tx<MyProfile[]>`select * from api.my_profile()`,
        tx<BarRegistration[]>`select * from api.my_bar_registrations()`,
        tx<FirmProfile[]>`select * from api.firm_profile_view()`,
        tx<TeamPerson[]>`select * from api.my_team()`,
        tx<TeamInvitation[]>`select * from api.team_invitations()`,
        tx<Seats[]>`select * from api.my_seats()`,
        tx<PersonalityRow[]>`select * from api.personality_view()`,
        tx<AreaScriptsRow[]>`select * from api.area_scripts_view()`,
        tx<FirmBrand[]>`select * from api.firm_brand_view()`,
        tx<FirmLetterhead[]>`select * from api.firm_letterhead_view()`,
      ] as const,
  );
  const [facts, profile, registrations, firm, people, invitations, seats, personality, scripts, brand, letterhead] =
    results;
  return {
    viewer,
    facts: facts[0] ?? null,
    profile: profile[0] ?? null,
    registrations,
    firm: firm[0] ?? null,
    people,
    invitations,
    seats: seats[0] ?? null,
    personality: personalityOf(personality[0]),
    scripts: scripts.map(areaScriptsOf),
    brand: brand[0] ?? null,
    letterhead: letterhead[0] ?? null,
  };
}

/** What the settings' page "Roteiros das áreas" reads (parity ID-036, ID-A09): the setup's facts and the scripts. */
export async function readFirmScripts(
  claims: Claims,
): Promise<{ viewer: Viewer; facts: SetupFacts | null; scripts: AreaScripts[] }> {
  const { viewer, results } = await read(
    claims,
    (tx) =>
      [
        tx<SetupFacts[]>`select * from api.setup_view()`,
        tx<AreaScriptsRow[]>`select * from api.area_scripts_view()`,
      ] as const,
  );
  return { viewer, facts: results[0][0] ?? null, scripts: results[1].map(areaScriptsOf) };
}

/** What the home's list "Deixe o escritório pronto" reads (parity ID-028): the setup's own facts alone. */
export async function readSetupFacts(claims: Claims): Promise<{ viewer: Viewer; facts: SetupFacts | null }> {
  const { viewer, results } = await read(claims, (tx) => [tx<SetupFacts[]>`select * from api.setup_view()`] as const);
  return { viewer, facts: results[0][0] ?? null };
}

/** What the Atendente's tab "Perfil" reads (ID-035): the firm's profile, the one in force and a draft, as the step. */
export async function readFirmPersonality(
  claims: Claims,
): Promise<{ viewer: Viewer; personality: Personality | null }> {
  const { viewer, results } = await read(
    claims,
    (tx) => [tx<PersonalityRow[]>`select * from api.personality_view()`] as const,
  );
  return { viewer, personality: personalityOf(results[0][0]) };
}

/** A legal text in force that a person accepts to use OneJur (parity ID-A01). */
export interface TermAsked {
  id: string;
  key: string;
  /** What the text is ("Termos de uso"). */
  name: string;
  version: number;
  title: string;
  body: string;
  /** Whoever reads already accepted this very version. */
  accepted: boolean;
}

/** The legal texts an account is created under, in force today: none until the company publishes them (D9). */
export async function readTermsAsked(): Promise<readonly Pick<TermAsked, "id" | "key" | "name">[]> {
  return asServer((tx) => tx<Pick<TermAsked, "id" | "key" | "name">[]>`select id, key, name from api.terms_asked()`);
}

/** The legal texts in force, with which ones the person accepted, and who reads. */
export async function readTermsOwed(claims: Claims): Promise<{ viewer: Viewer; terms: readonly TermAsked[] }> {
  const { viewer, results } = await read(claims, (tx) => [tx<TermAsked[]>`select * from api.terms_asked()`] as const);
  return { viewer, terms: results[0] };
}

/** A legal text as its public page reads it (parity OP-024); with no version yet, its name alone. */
export interface LegalText {
  key: string;
  name: string;
  version: number | null;
  title: string | null;
  body: string | null;
  published_at: Date | null;
}

export async function readLegalText(key: string): Promise<LegalText | null> {
  if (!/^[a-z][a-z-]{1,30}$/u.test(key)) return null;
  const rows = await asServer((tx) => tx<LegalText[]>`select * from api.legal_text(${key})`);
  return rows[0] ?? null;
}

/** Where the person's request to delete their account stands, and what a deletion would take (parity ID-A13). */
export interface MyDataRequest {
  request: {
    state: "open" | "declined";
    asked_at: string;
    due_at: string;
    closed_at: string | null;
    answer: string | null;
  } | null;
  /** The most days a request waits for its answer. */
  days: number;
  firm: string | null;
  /** The firm goes with the person: they are its only one. */
  goes: boolean;
  /** They are the titular of a firm with other people, and hand it over first. */
  owns_others: boolean;
}

export async function readMyDataRequest(claims: Claims): Promise<{ viewer: Viewer; data: MyDataRequest | null }> {
  const { viewer, results } = await read(
    claims,
    (tx) => [tx<{ data: MyDataRequest }[]>`select api.my_data_request() as data`] as const,
  );
  return { viewer, data: results[0][0]?.data ?? null };
}
