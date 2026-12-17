// What the Agenda reads (parity TR-040 to TR-045), each in one transaction: who looks with the days on screen or the
// list of hearings; another month's days; the lawsuits a deadline or a hearing is written for; and, by the server's
// own role with the token of an address, a person's calendar link and the e-mail's stop link.
import { asServer, read, type Claims, type Viewer } from "../../infra/db.ts";
import type { HearingKind, HearingMode } from "./views/agenda.ts";

export interface AgendaMe {
  today: string;
  me: {
    id: string;
    whole_firm: boolean;
    morning_email: boolean;
    link_at: string | null;
    writes: boolean;
    in_visit: boolean;
  };
  team: { id: string; name: string }[];
  acts: { slug: string; name: string; days: number; counting: "business" | "calendar"; kinds: string[] }[];
  /** Whether the firm has its Conteúdo on (F12): the calendar of its pieces is drawn only then. */
  content_on: boolean;
  /** The items of today and the next two days, what the e-mail of the morning says (private.agenda_items). */
  morning: unknown;
}

export const HEARING_VIEWS = ["proximas", "sem_resultado", "realizadas", "canceladas"] as const;
export type HearingView = (typeof HEARING_VIEWS)[number];

export interface HearingListRow {
  id: string;
  kind: HearingKind;
  starts_at: string;
  zone: string;
  day: string;
  time: string;
  mode: HearingMode;
  place: string | null;
  link: string | null;
  status: "scheduled" | "held" | "cancelled";
  result: "acordo" | "sem_acordo" | "instrucao" | "sentenca" | "outro" | null;
  cancel_reason: string | null;
  origin: "publication" | "person";
  attendee: string | null;
  attendee_alone: boolean;
  /** Why a notice of this hearing, still ahead, cannot reach the client now; null when it can. */
  unnotified: string | null;
  calendar: "written" | "waiting" | "failed" | "lost" | null;
  case_id: string;
  case_number: number | null;
  is_test: boolean;
  lawsuit_id: string;
  cnj: string | null;
  court: string;
}

/** A publication triaged as a hearing that still owes one, with what OneJur read of the hearing. */
export interface OwingRow {
  id: string;
  available_on: string;
  court: string;
  cnj: string | null;
  kind: string;
  document_type: string | null;
  case_id: string | null;
  case_number: number | null;
  is_test: boolean;
  lawsuit_id: string;
  read: {
    day?: string;
    time?: string;
    kind?: string;
    mode?: string;
    place?: string;
    link?: string;
  } | null;
  code: string;
}

export interface HearingList {
  view: HearingView;
  page: number;
  size: number;
  counts: Record<HearingView, number>;
  calendar: "ok" | "lost" | null;
  rows: HearingListRow[];
  owing: OwingRow[];
  writes: boolean;
}

export type AgendaAsk = { kind: "days"; from: string; to: string } | { kind: "list"; view: HearingView; page: number };

/**
 * The Agenda's page in one read: who looks (today, the people, their e-mail and link, what they write) and, by the way
 * it is seen, the days of the calendar on screen or a page of the list of hearings.
 */
export async function readAgenda(
  claims: Claims,
  ask: AgendaAsk,
): Promise<{ viewer: Viewer; me: AgendaMe | null; days: unknown; list: HearingList | null }> {
  const { viewer, results } = await read(
    claims,
    (tx) =>
      [
        tx<{ v: AgendaMe | null }[]>`select api.agenda_me() as v`,
        ask.kind === "days"
          ? tx<{ v: unknown }[]>`select api.agenda_range(${ask.from}::date, ${ask.to}::date) as v`
          : tx<{ v: HearingList | null }[]>`select api.agenda_hearings(${ask.view}, ${ask.page}) as v`,
      ] as const,
  );
  const second = results[1][0]?.v ?? null;
  return {
    viewer,
    me: results[0][0]?.v ?? null,
    days: ask.kind === "days" ? second : null,
    list: ask.kind === "list" ? (second as HearingList | null) : null,
  };
}

/** Another month's days, asked by the calendar when it moves past the days it holds. */
export async function readAgendaDays(
  claims: Claims,
  from: string,
  to: string,
): Promise<{ viewer: Viewer; days: unknown }> {
  const { viewer, results } = await read(
    claims,
    (tx) => [tx<{ v: unknown }[]>`select api.agenda_range(${from}::date, ${to}::date) as v`] as const,
  );
  return { viewer, days: results[0][0]?.v ?? null };
}

export interface LawsuitChoice {
  id: string;
  cnj: string;
  court: string;
  kind: string | null;
  case_id: string;
  case_number: number;
  is_test: boolean;
}

/** The lawsuits a deadline or a hearing is written for, by the case's number or the lawsuit's, typed in the request. */
export async function readLawsuitChoices(
  claims: Claims,
  query: string,
): Promise<{ viewer: Viewer; lawsuits: LawsuitChoice[] }> {
  const { viewer, results } = await read(
    claims,
    (tx) => [tx<{ v: LawsuitChoice[] | null }[]>`select api.agenda_lawsuits(${query}) as v`] as const,
  );
  return { viewer, lawsuits: results[0][0]?.v ?? [] };
}

/** What a person's calendar link answers, by its token; null when it does not open. */
export async function readCalendarFeed(token: string): Promise<Record<string, unknown> | null> {
  return asServer(async (tx) => {
    const [row] = await tx<{ v: Record<string, unknown> | null }[]>`select api.agenda_feed(${token}) as v`;
    return row?.v ?? null;
  });
}

/** Whether an e-mail's stop link opens, and whether the e-mail of the morning is already stopped. */
export async function readStopLink(token: string): Promise<{ stopped: boolean } | null> {
  return asServer(async (tx) => {
    const [row] = await tx<{ v: { stopped: boolean } | null }[]>`select api.morning_email_link(${token}) as v`;
    return row?.v ?? null;
  });
}
