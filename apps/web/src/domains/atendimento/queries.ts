// The reads of the attendance (docs/PLANO.md F4; parity AT-001, AT-020): the firm's WhatsApp, its conversations and
// one conversation's thread, each one read pipelined in the request's transaction with the viewer; and the
// simulator's page, read by the app's server role.
import { asServer, read, type Claims, type Viewer } from "../../infra/db.ts";

export interface WhatsAppNumber {
  id: string;
  provider: "meta" | "openwa" | "simulator";
  display_phone: string;
  verified_name: string | null;
  state: "active" | "disconnected";
  mode: "cloud" | "coexistence";
  /** Only for the simulator: the address of its page. */
  phone_number_id: string | null;
  connected_at: string;
  disconnected_at: string | null;
  disconnect_reason: string | null;
  /** Only for WhatsApp Web: whether the session answers, and since when it does not. */
  web_state: "ready" | "offline" | null;
  web_offline_since: string | null;
}

/** A linking of the firm's number by the QR of WhatsApp Web, open or ended in the last ten minutes. */
export interface WebLink {
  id: string;
  state: "asked" | "starting" | "qr" | "linked" | "expired" | "failed" | "cancelled";
  /** The QR is read again for the number in use. */
  again: boolean;
  /** Only for who manages the firm account. */
  qr: string | null;
  qr_at: string | null;
  failure: string | null;
  created_at: string;
  ended_at: string | null;
}

export interface WhatsAppView {
  manages: boolean;
  /** The operator keeps the firm's simulators on (the user, 2026-12-16): the simulator may be its number. */
  stand_ins: boolean;
  number: WhatsAppNumber | null;
  link: WebLink | null;
  /** The firm's acceptance of the risk of WhatsApp Web for the process notices (D34, D55), or null. */
  web_risk: { accepted_at: string; accepted_by: string | null } | null;
}

export interface CaseNotices {
  sent: {
    id: number;
    kind: string;
    person: string | null;
    at: string;
    state: string;
    error: string | null;
    body: string | null;
  }[];
  due: { kind: string; person: string; due_at: string; later: boolean; blocker: string | null }[];
  /** Who of the case is told, whether they have a WhatsApp, and how the notices to them were stopped. */
  people: { person_id: string; name: string; phone: boolean; stopped: "keyword" | "link" | "firm" | null }[];
}

export const INBOX_VIEWS = ["todas", "equipe", "onejur"] as const;
export type InboxView = (typeof INBOX_VIEWS)[number];

export interface ConversationRow {
  id: string;
  wa_id: string;
  name: string | null;
  person_id: string | null;
  last_message_at: string | null;
  last_preview: string | null;
  last_direction: "in" | "out" | null;
  unread: number;
  holder: "onejur" | "person" | "phone";
  held_by: string | null;
  stopped: boolean;
  /** Since when the client waits for an answer, or null. */
  waits_since: string | null;
  /** Whose turn that wait is: OneJur's, or the team's (AT-052). */
  wait_owner: "onejur" | "team" | null;
  /** The area of the person's latest case. */
  area: string | null;
  /** Whether the conversation came from an ad (AT-016). */
  from_ad: boolean;
  /** What of it waits for the reader, and why (private.team_owes_why): the rule of "Esperando você". */
  owes: ConversationOwes | null;
  /** Who wrote the last message: the client, a person of the firm (by name, or the reader), OneJur or the phone. */
  last_author: "client" | "person" | "onejur" | "phone" | null;
  last_by: string | null;
  last_by_me: boolean | null;
  total: string;
}

/** What a conversation waits for from the reader (AT-053): OneJur called a person, its answer waits for "Enviar", or a
 * meeting held waits for how the case goes on. */
export type ConversationOwes = "called" | "draft" | "meeting";

/** The filters of the list (AT-048), one at a time. */
export const INBOX_FILTERS = ["janela", "espera", "nao_lidas", "rascunho", "minhas", "falhas", "pararam"] as const;
export type InboxFilter = (typeof INBOX_FILTERS)[number];

/** What the list is asked for besides its view: one filter, a search and the order. */
export interface InboxAsk {
  filter: InboxFilter | null;
  query: string | null;
  order: "recentes" | "espera";
  /** A case of the person's in this area (AT-048). */
  area?: string | null;
  /** Who holds it: onejur, me, phone, or a person of the firm by id (AT-048). */
  holder?: string | null;
}

export type InboxCounts = Record<"todas" | "equipe" | "onejur", number> & {
  /** The firm's areas, which the filter by area offers. */
  areas: { id: string; name: string }[];
};

export interface ThreadMessage {
  id: string;
  direction: "in" | "out";
  author: "client" | "person" | "onejur" | "phone";
  kind: string;
  body: string | null;
  /** A reminder of payment in the firm's name (FI-039): its text only to who reads the books. */
  reminder?: boolean;
  state: "received" | "queued" | "sending" | "sent" | "delivered" | "read" | "failed" | "unconfirmed";
  error_code: string | null;
  by: string | null;
  /** OneJur's answer a person sent as it was written: who approved it. */
  approved_by?: string | null;
  /** A media the client sent (AT-012): the firm's file it was kept in, or where its fetching stands. */
  media?: {
    state: "fetching" | "stored" | "gone" | "refused" | null;
    file_id: string | null;
    name: string | null;
    mime: string | null;
    bytes: number | null;
    transcript: string | null;
    hearing: boolean | null;
  } | null;
  /** A retomada of the Funil (MK-019): its step and how many the rule has. */
  followup?: { step: number; total: number } | null;
  at: string;
  /** When OneJur received or wrote it: the thread's order (the vendor's time comes in whole seconds). */
  received_at: string;
  /** An answer that ended a client's wait: in how long, and whose (AT-049, AT-052). */
  answered: { seconds: number; by: "onejur" | "person" } | null;
}

/** A line of the conversation's thread that is no message: what OneJur or the team did (AT-049). */
export interface ThreadEvent {
  id: number;
  kind: string;
  at: string;
  detail: {
    number?: number;
    reason?: string;
    law_area?: string;
    kind?: string;
    name?: string | null;
    to?: string;
    /** The Funil's card the Remarketing lost, brought back or a person undid (atendimento-19). */
    card?: string;
    /** The stage the card went back to. */
    stage?: string;
    /** The loss may still be undone here, by the reader. */
    undo?: boolean;
  };
  by: string | null;
}

export interface Thread {
  id: string;
  wa_id: string;
  name: string | null;
  profile_name: string | null;
  person_id: string | null;
  holder: "onejur" | "person" | "phone";
  held_by: string | null;
  held_by_me: boolean;
  unread: number;
  /** What of it waits for the reader, and why: the rule of the list's rows. */
  owes?: ConversationOwes | null;
  /** Whether the reader says how the case goes on after a meeting (a sócio, an advogado or who manages the firm). */
  decides?: boolean;
  /** Messages older than the ones read exist. */
  older?: boolean;
  window_until: string | null;
  stopped: boolean;
  number_active: boolean;
  /** OneJur passed it to the team, with why. */
  waits_team: { since: string; reason: string } | null;
  /** OneJur's answer that waits for a person to press "Enviar". */
  draft: { text: string; at: string; why: "approval" | "publicity" | null } | null;
  /** The cases of the person, once the conversation knows them. */
  cases: { id: string; number: number }[];
  /** The meeting with a lawyer that waits or comes next (AT-032), and whether it began. */
  meeting: CaseMeeting | null;
  /** The contact's card (AT-051): the person, where they live, their cases. */
  contact: {
    name: string;
    city: string | null;
    uf: string | null;
    since: string;
    cases: { id: string; number: number; stage: string; area: string | null; lawyer: string | null }[];
    /** "Inadimplente" by the books (FI-082), once the firm opened them; never the value. */
    overdue: boolean;
    /** Whether the reader reads the books, for "Ver no Financeiro". */
    books: boolean;
  } | null;
  /** What OneJur and the team did in the conversation (AT-049), the latest fifty. */
  events: ThreadEvent[];
  /** The ad the conversation came from (AT-016): its title and kind, and when. */
  ad: { headline: string | null; source_type: string | null; at: string } | null;
  /** Who the person said referred the firm (MK-033), and when they said it. */
  referral: { name: string; at: string } | null;
  /** The messages for later that wait or could not go out (AT-050). */
  scheduled: {
    id: string;
    body: string;
    at: string;
    status: "waiting" | "failed";
    code: "window_closed" | "number_disconnected" | "stopped" | "author_left" | null;
    mine: boolean;
    by: string | null;
  }[];
  /** The team's notes, never sent. */
  notes: { id: string; body: string; at: string; by: string | null }[];
  messages: ThreadMessage[];
}

export interface QuickReplies {
  replies: { id: string; shortcut: string; body: string }[];
  /** The people of the firm a note may cite. */
  people: { id: string; name: string }[];
}

/** The firm's ready answers and the people a note may cite. */
export async function readQuickReplies(claims: Claims): Promise<{ viewer: Viewer; quick: QuickReplies | null }> {
  const { viewer, results } = await read(
    claims,
    (tx) => [tx<{ q: QuickReplies | null }[]>`select api.quick_replies() as q`] as const,
  );
  return { viewer, quick: results[0][0]?.q ?? null };
}

/** The firm's WhatsApp, for Conexões. */
export async function readWhatsapp(claims: Claims): Promise<{ viewer: Viewer; view: WhatsAppView | null }> {
  const { viewer, results } = await read(
    claims,
    (tx) => [tx<{ v: WhatsAppView | null }[]>`select api.whatsapp_view() as v`] as const,
  );
  return { viewer, view: results[0][0]?.v ?? null };
}

/** The most pages of fifty the list draws at once ("Mostrar mais"), and the most messages of a thread. */
export const INBOX_PAGES_MAX = 10;
export const THREAD_MESSAGES_MAX = 500;

/**
 * The attendance in one read: the number, the conversations of a view (its first `pages` pages of fifty, "Mostrar mais"
 * asking the next), the counts of every view under the same filters and search and, when one is open, its thread with
 * its latest `messages`.
 */
export async function readInbox(
  claims: Claims,
  view: InboxView,
  pages: number,
  open: string | null,
  ask: InboxAsk = { filter: null, query: null, order: "recentes" },
  messages = 50,
): Promise<{
  viewer: Viewer;
  whatsapp: WhatsAppView | null;
  rows: ConversationRow[];
  counts: InboxCounts | null;
  thread: Thread | null;
  quick: QuickReplies | null;
}> {
  const count = Math.min(Math.max(1, Math.trunc(pages) || 1), INBOX_PAGES_MAX);
  const size = Math.min(Math.max(50, Math.trunc(messages) || 50), THREAD_MESSAGES_MAX);
  const { viewer, results } = await read(
    claims,
    (tx) =>
      [
        tx<{ v: WhatsAppView | null }[]>`select api.whatsapp_view() as v`,
        tx<{ t: Thread | null }[]>`select api.conversation_thread(${open}::uuid, ${size}::int) as t`,
        tx<{ q: QuickReplies | null }[]>`select api.quick_replies() as q`,
        tx<{ c: InboxCounts | null }[]>`
          select api.conversations_counts(${ask.filter}, ${ask.query}, ${ask.area ?? null}::uuid,
                                          ${ask.holder ?? null}) as c`,
        ...Array.from(
          { length: count },
          (_, at) => tx<ConversationRow[]>`
            select * from api.conversations_list(${view}, ${at + 1}::int, ${ask.filter}, ${ask.query}, ${ask.order},
                                                 ${ask.area ?? null}::uuid, ${ask.holder ?? null})`,
        ),
      ] as const,
  );
  return {
    viewer,
    whatsapp: results[0][0]?.v ?? null,
    thread: results[1][0]?.t ?? null,
    quick: results[2][0]?.q ?? null,
    counts: results[3][0]?.c ?? null,
    rows: results.slice(4).flatMap((page) => [...(page as readonly ConversationRow[])]),
  };
}

export interface SimulatorThread {
  firm: string;
  display_phone: string;
  active: boolean;
  messages: { direction: "in" | "out"; body: string | null; kind: string; state: string; at: string }[];
}

/** The simulator's page: what a client's phone shows of the conversation with a simulated number. */
export async function readWhatsappSimulator(phoneNumberId: string, waId: string): Promise<SimulatorThread | null> {
  if (!/^sim-[a-f0-9]{8,32}$/u.test(phoneNumberId) || !/^[0-9]{8,15}$/u.test(waId)) return null;
  const [row] = await asServer(
    (tx) => tx<{ t: SimulatorThread | null }[]>`select api.whatsapp_simulator_thread(${phoneNumberId}, ${waId}) as t`,
  );
  return row?.t ?? null;
}

export interface TeamRoom {
  id: string;
  name: string;
  archived: boolean;
  archive_reason: string | null;
  in: boolean;
  members: string[] | null;
  waiting: number;
  last_at: string | null;
}

export interface RoomsView {
  manages: boolean;
  people: { id: string; name: string }[];
  rooms: TeamRoom[];
  room: {
    id: string;
    name: string;
    archived: boolean;
    messages: { id: string; body: string; at: string; mine: boolean; by: string | null }[];
  } | null;
}

/** The team's rooms the reader sees and, when one is chosen and they are in it, its messages. */
export async function readRooms(
  claims: Claims,
  room: string | null,
): Promise<{ viewer: Viewer; view: RoomsView | null }> {
  const { viewer, results } = await read(
    claims,
    (tx) => [tx<{ v: RoomsView | null }[]>`select api.rooms_view(${room}::uuid) as v`] as const,
  );
  return { viewer, view: results[0][0]?.v ?? null };
}

/** The process notices of a case, for its page (parity AT-058): what went and what is owed, with what holds it. */
export async function readCaseNotices(claims: Claims, caseId: string): Promise<CaseNotices | null> {
  const { viewer, results } = await read(
    claims,
    (tx) => [tx<{ n: CaseNotices | null }[]>`select api.case_notices(${caseId}::uuid) as n`] as const,
  );
  return viewer.ok ? (results[0][0]?.n ?? null) : null;
}

export interface Colleague {
  id: string;
  name: string;
  oab_uf: string;
  oab_number: string;
  city: string;
  phone: string | null;
  email: string | null;
  areas: string[];
  referrals: number;
}

export interface AttendantView {
  manages: boolean;
  name: string | null;
  firm: string;
  number: { display_phone: string; provider: "meta" | "openwa" | "simulator" } | null;
  served: { name: string; law_area: string | null }[];
  unserved: { key: string; name: string }[];
  colleagues: Colleague[];
  referrals: { at: string; colleague: string; area: string; contact: string; conversation: string }[];
}

/** The people referred to a colleague in a month (D37, MK-080): the list the Funil's line opens, with its count. */
export interface ReferralsMonth {
  /** The first day of the month, yyyy-mm-dd. */
  month: string;
  /** How many people, the Funil's count; `items` holds the newest 200. */
  people: number;
  items: {
    conversation: string;
    contact: string;
    at: string;
    lines: { area: string; colleague: string; at: string }[];
  }[];
}

/**
 * The Atendente page (parity AT-057, AT-025, AT-028): the attendant, its areas and the colleagues outside the firm;
 * with a month (yyyy-mm-dd, its first day), also the people referred in it, in the same trip.
 */
export async function readAttendant(
  claims: Claims,
  referralsMonth: string | null = null,
): Promise<{ viewer: Viewer; view: AttendantView | null; referrals: ReferralsMonth | null }> {
  const { viewer, results } = await read(
    claims,
    (tx) =>
      [
        tx<{ v: AttendantView | null }[]>`select api.attendant_view() as v`,
        tx<{ v: ReferralsMonth | null }[]>`
          select case when ${referralsMonth !== null}::boolean then api.referrals_month(${referralsMonth}::date) end as v`,
      ] as const,
  );
  return { viewer, view: results[0][0]?.v ?? null, referrals: results[1][0]?.v ?? null };
}

export interface MeetingSpan {
  dia: number;
  de: string;
  ate: string;
}

export interface LawyerHours {
  user_id: string;
  name: string;
  function: "socio" | "advogado";
  minutes: number;
  gap: number;
  mode: "call" | "video" | "office";
  video_link: string | null;
  set: boolean;
  hours: MeetingSpan[];
}

export interface MeetingHoursView {
  me: string;
  manages: boolean;
  lawyers: LawyerHours[];
}

/** The Horários tab (parity AT-057, AT-032): each lawyer's way of meeting clients and weekly hours. */
export async function readMeetingHours(claims: Claims): Promise<{ viewer: Viewer; view: MeetingHoursView | null }> {
  const { viewer, results } = await read(
    claims,
    (tx) => [tx<{ v: MeetingHoursView | null }[]>`select api.meeting_hours_view() as v`] as const,
  );
  return { viewer, view: results[0][0]?.v ?? null };
}

/** A meeting with a lawyer as the case and the conversation read it (parity AT-032). */
export interface CaseMeeting {
  id: string;
  status: "offered" | "to_person" | "scheduled" | "done" | "cancelled";
  blocks: boolean;
  subject: string | null;
  case_id: string | null;
  case_number: number | null;
  lawyer: string | null;
  offered: { inicio: string; fim: string }[];
  starts_at: string | null;
  ends_at: string | null;
  mode: "call" | "video" | "office" | null;
  video_link: string | null;
  reminder: "sent" | "not_sent" | null;
  outcome: "seguir" | "remarcar" | "faltou" | null;
  decided_at: string | null;
  paused: boolean;
  held?: boolean;
}

export interface CaseMeetings {
  decides: boolean;
  paused: { since: string } | null;
  meetings: CaseMeeting[];
}

/** A case's meetings with a lawyer, for its page (parity AT-032). */
export async function readCaseMeetings(claims: Claims, caseId: string): Promise<CaseMeetings | null> {
  const { viewer, results } = await read(
    claims,
    (tx) => [tx<{ m: CaseMeetings | null }[]>`select api.case_meetings(${caseId}::uuid) as m`] as const,
  );
  return viewer.ok ? (results[0][0]?.m ?? null) : null;
}

export interface FirmMessage {
  key: "greeting" | "called_person" | "colleague_referral" | "case_opened" | "link_steps" | "not_now";
  moment: "primeiro_contato" | "caso_aberto" | "duvidas";
  required: string[];
  allowed: string[];
  max_len: number;
  firm: { version: number; body: string | null; at: string; by: string | null } | null;
}

export interface FirmMessagesView {
  manages: boolean;
  messages: FirmMessage[];
}

/** The Mensagens tab (parity AT-026): the messages a firm may write in its own words, with its text in force. */
export async function readFirmMessages(claims: Claims): Promise<FirmMessagesView | null> {
  const { viewer, results } = await read(
    claims,
    (tx) => [tx<{ v: FirmMessagesView | null }[]>`select api.firm_messages_view() as v`] as const,
  );
  return viewer.ok ? (results[0][0]?.v ?? null) : null;
}

/** A test conversation of the attendant's test phone, as its own person reads it (parity AT-038). */
export interface AttendantTest {
  status: "waiting" | "done" | "failed";
  messages: { de: "pessoa" | "onejur"; texto: string }[];
  outcome: {
    acts: "answer" | "open_case" | "triage" | "refer" | "call_team" | "meeting";
    area?: string;
    colleague?: string;
    why?: string;
    held?: boolean;
  } | null;
  code: string | null;
}

/** One test conversation of the reader's own, under the policies: another person's is not found. */
export async function readAttendantTest(
  claims: Claims,
  id: string,
): Promise<{ viewer: Viewer; test: AttendantTest | null }> {
  const { viewer, results } = await read(
    claims,
    (tx) =>
      [
        tx<AttendantTest[]>`
          select status, messages, outcome, code from msg.attendant_tests where id = ${id}`,
      ] as const,
  );
  return { viewer, test: viewer.ok ? (results[0][0] ?? null) : null };
}

/** The open cases a test may be written as the client of (AT-038): the newest thirty, with their client's first name. */
export interface TestCase {
  id: string;
  number: number;
  area: string | null;
  client: string | null;
}

export async function readTestCases(claims: Claims): Promise<{ viewer: Viewer; cases: TestCase[] | null }> {
  const { viewer, results } = await read(
    claims,
    (tx) => [tx<{ v: TestCase[] | null }[]>`select api.attendant_test_cases() as v`] as const,
  );
  return { viewer, cases: viewer.ok ? (results[0][0]?.v ?? []) : null };
}

/** A suggested answer of the reader's own (parity AT-037), under the policies: another person's is not found. */
export interface Suggestion {
  status: "waiting" | "done" | "failed";
  body: string | null;
  flagged: boolean;
  code: string | null;
}

export async function readSuggestion(
  claims: Claims,
  id: string,
): Promise<{ viewer: Viewer; suggestion: Suggestion | null }> {
  const { viewer, results } = await read(
    claims,
    (tx) => [tx<Suggestion[]>`select status, body, flagged, code from msg.suggestions where id = ${id}`] as const,
  );
  return { viewer, suggestion: viewer.ok ? (results[0][0] ?? null) : null };
}
