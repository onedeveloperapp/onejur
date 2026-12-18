// The agenda of a firm and of each person in it (parity TR-040 to TR-046; carried from the old lib/agenda/agenda.ts,
// the canvas the owner approved on 2026-12-04), as pure rules: the fatal deadlines with the internal one the firm
// works to (internalDeadline of @onejur/rules, some of the court's business days before), the hearings in their own
// zone, the sessions of judgment with the limit to register for oral argument, who answers for each, the grids of a
// day, a week and a month, and what the e-mail of the morning says.
//
// What an e-mail or a calendar link says of an item is the act's name, or "Prazo", and the case's number: never a
// typed title, which may hold the client's name. The words come from the caller (`Say`), so the same rule writes the
// screen's, the e-mail's and the calendar link's.
import { internalDeadline, nationalHoliday, type DeadlineSkip } from "@onejur/rules/deadlines";

export const HEARING_KINDS = ["conciliacao", "instrucao", "una", "outra"] as const;
export type HearingKind = (typeof HEARING_KINDS)[number];
export const HEARING_MODES = ["presencial", "videoconferencia", "hibrida"] as const;
export type HearingMode = (typeof HEARING_MODES)[number];
export const PUBLICATION_CATEGORIES = ["prazo", "audiencia", "decisao", "pagamento", "ciencia", "outro"] as const;
export type PublicationCategory = (typeof PUBLICATION_CATEGORIES)[number];

/** The words of a key of the agenda's catalog, with its values: the rules ask, the caller says. */
export type Say = (key: string, values?: Readonly<Record<string, string | number>>) => string;

export interface AgendaDeadline {
  id: string;
  act: string | null;
  actName: string | null;
  /** The typed title: shown on the firm's own screens only, never in an e-mail or a calendar link. */
  title: string;
  status: "to_confirm" | "open" | "review";
  /** The fatal day: the day confirmed, or the rule's before a confirmation. */
  day: string;
  /** The internal day, some business days before; null when the firm switched it off or it cannot be told. */
  internalOn: string | null;
  caseId: string | null;
  caseNumber: number | null;
  isTest: boolean;
  cnj: string;
  court: string;
  lawsuitId: string | null;
  changedAt: string | null;
  people: string[];
}

export interface AgendaHearing {
  id: string;
  kind: HearingKind;
  mode: HearingMode;
  status: "scheduled" | "held" | "cancelled";
  startsAt: string;
  timeZone: string;
  place: string | null;
  /** Who goes, of the firm or of its list of who goes with no account. */
  attendee: string | null;
  caseId: string | null;
  caseNumber: number | null;
  isTest: boolean;
  cnj: string;
  court: string;
  lawsuitId: string | null;
  changedAt: string | null;
  people: string[];
}

/** A session of judgment of an appeal: no hearing of the client's, and the limit to register to argue. */
export interface AgendaSession {
  id: string;
  kind: "virtual" | "presencial";
  startsOn: string;
  /** "HH:MM" in Brasília, when the pauta says it. */
  startsAt: string | null;
  /** The last day to register for oral argument, once counted, and until which hour of it. */
  limitOn: string | null;
  limitHour: string | null;
  /** The firm's word: it registered, or it will not argue; pending while nobody said. */
  oral: "pending" | "registered" | "declined";
  caseId: string | null;
  caseNumber: number | null;
  isTest: boolean;
  cnj: string;
  court: string;
  lawsuitId: string | null;
  changedAt: string | null;
  people: string[];
}

/**
 * A publication on the day the DJEN made it available: what it was triaged as (null while nobody triaged it) and
 * whether the awareness of OneJur's triage is still owed. Never what the AI read, nor the text.
 */
export interface AgendaPublication {
  id: string;
  availableOn: string;
  court: string;
  cnj: string;
  /** What the DJEN calls the communication ("Intimação"), and what the court published under it ("Sentença"). */
  kind: string;
  documentType: string | null;
  category: PublicationCategory | null;
  ackOwed: boolean;
  caseId: string | null;
  caseNumber: number | null;
  isTest: boolean;
}

/** A meeting with a lawyer, set or held (never one cancelled): the lawyer's while of the firm. */
export interface AgendaMeeting {
  id: string;
  status: "scheduled" | "done";
  outcome: "seguir" | "remarcar" | "faltou" | null;
  startsAt: string;
  endsAt: string;
  mode: "call" | "video" | "office";
  timeZone: string;
  contact: string;
  conversationId: string | null;
  caseId: string | null;
  caseNumber: number | null;
  isTest: boolean;
  changedAt: string | null;
  people: string[];
  /** The Funil's areas the meeting is of: its person has a card there (D37), for the cut "Reuniões do mês" opens. */
  areas: { id: string; name: string }[];
}

/** A task of a person with a day (TR-040, F11): its owner's, open or done; never OneJur's own work. */
export interface AgendaTask {
  id: string;
  title: string;
  day: string;
  done: boolean;
  caseId: string | null;
  caseNumber: number | null;
  isTest: boolean;
  changedAt: string | null;
  people: string[];
}

/** A piece of the firm's Conteúdo with a day (F12, MK-048): the day planned, or the day a published one went out. */
export interface AgendaContent {
  id: string;
  title: string;
  day: string;
  status: "em_fila" | "produzindo" | "em_validacao" | "aguardando" | "publicado";
  areaName: string | null;
  changedAt: string | null;
}

/** A day of a court's calendar with no deadline: closed, or with the terms suspended. */
export interface CourtDay {
  court: string;
  day: string;
  kind: "closed" | "suspended";
  label: string;
  /** Whom it applies to; empty for every one. */
  proceedingKinds: string[];
  systems: string[];
  comarcas: string[];
}

/** Where a lawsuit of the firm still open runs: what decides whether a court's day touches the firm. */
export interface CourtPlace {
  court: string;
  kind: string | null;
  system: string | null;
  comarca: string | null;
}

export interface AgendaItems {
  deadlines: AgendaDeadline[];
  hearings: AgendaHearing[];
  sessions: AgendaSession[];
  /** The calendars only the screen draws; the morning's e-mail and the calendar link never do. */
  publications: AgendaPublication[];
  meetings: AgendaMeeting[];
  /** The people's tasks with a day (F11): only the screen draws them. */
  tasks: AgendaTask[];
  /** The Conteúdo's pieces with a day, of the firm's own areas (F12): only the screen draws them. */
  content: AgendaContent[];
  courtDays: CourtDay[];
  courtPlaces: CourtPlace[];
}

/** How long a hearing stands on the grid of a week, in minutes. */
export const HEARING_MINUTES = 60;

const DAY = /^\d{4}-\d{2}-\d{2}$/u;
const isDay = (value: unknown): value is string => typeof value === "string" && DAY.test(value.slice(0, 10));
const dayOf = (value: unknown): string | null => (isDay(value) ? value.slice(0, 10) : null);
/** An hour the database writes as a time ("14:00:00"), as "14:00"; null otherwise. */
const hourOf = (value: unknown): string | null =>
  typeof value === "string" && /^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/u.test(value) ? value.slice(0, 5) : null;
const text = (value: unknown): string | null => (typeof value === "string" && value !== "" ? value : null);
const moment = (value: unknown): string | null =>
  typeof value === "string" && !Number.isNaN(Date.parse(value)) ? value : null;
const numberOf = (value: unknown): number | null => (typeof value === "number" ? value : null);
const ids = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];
const words = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter((item): item is string => typeof item === "string" && item !== "") : [];
const list = (value: unknown): Record<string, unknown>[] =>
  Array.isArray(value)
    ? value.filter((item): item is Record<string, unknown> => typeof item === "object" && item !== null)
    : [];
const oneOf = <T extends string>(options: readonly T[], value: unknown, fallback: T): T =>
  (options as readonly unknown[]).includes(value) ? (value as T) : fallback;

const SKIP_REASONS = ["suspension", "court_suspension", "closed", "holiday", "partial"] as const;

function skipsOf(value: unknown): DeadlineSkip[] {
  return list(value).flatMap((row): DeadlineSkip[] => {
    const from = dayOf(row.from);
    const to = dayOf(row.to);
    if (!from || !to || !(SKIP_REASONS as readonly unknown[]).includes(row.reason)) return [];
    return [{ from, to, reason: row.reason as DeadlineSkip["reason"], label: text(row.label) ?? "" }];
  });
}

/**
 * The internal day of a deadline (TR-046): from its fatal day back over the days its count saw, never before its
 * first, by the firm's days for its act; the day kept at the count when the count's own days are not at hand.
 */
export function internalDayOf(row: {
  day: string;
  dueOn: string | null;
  internalOn: string | null;
  startsOn: string | null;
  skipped: DeadlineSkip[];
  days: number;
}): string | null {
  if (!Number.isInteger(row.days) || row.days <= 0) return null;
  if (row.startsOn) {
    const internal = internalDeadline({ dueOn: row.day, startsOn: row.startsOn, skipped: row.skipped }, row.days);
    return internal && internal !== row.day ? internal : null;
  }
  return row.dueOn === row.day && row.internalOn && row.internalOn < row.day ? row.internalOn : null;
}

/** The items the database answered (private.agenda_items), each deadline with its internal day by the firm's days. */
export function readAgendaItems(raw: unknown): AgendaItems {
  const answer = (typeof raw === "object" && raw !== null ? raw : {}) as Record<string, unknown>;
  const deadlines = list(answer.deadlines).flatMap((row): AgendaDeadline[] => {
    const id = text(row.id);
    const day = dayOf(row.day);
    if (!id || !day || (row.status !== "to_confirm" && row.status !== "open" && row.status !== "review")) return [];
    return [
      {
        id,
        act: text(row.act),
        actName: text(row.act_name),
        title: text(row.title) ?? "",
        status: row.status,
        day,
        internalOn: internalDayOf({
          day,
          dueOn: dayOf(row.due_on),
          internalOn: dayOf(row.internal_on),
          startsOn: dayOf(row.starts_on),
          skipped: skipsOf(row.skipped),
          days: numberOf(row.internal_days) ?? 0,
        }),
        caseId: text(row.case_id),
        caseNumber: numberOf(row.case_number),
        isTest: row.is_test === true,
        cnj: text(row.cnj) ?? "",
        court: text(row.court) ?? "",
        lawsuitId: text(row.lawsuit_id),
        changedAt: text(row.changed_at),
        people: ids(row.people),
      },
    ];
  });
  const hearings = list(answer.hearings).flatMap((row): AgendaHearing[] => {
    const id = text(row.id);
    const startsAt = moment(row.starts_at);
    if (!id || !startsAt) return [];
    return [
      {
        id,
        kind: oneOf(HEARING_KINDS, row.kind, "outra"),
        mode: oneOf(HEARING_MODES, row.mode, "presencial"),
        status: oneOf(["scheduled", "held", "cancelled"] as const, row.status, "scheduled"),
        startsAt,
        timeZone: text(row.zone) ?? "America/Sao_Paulo",
        place: text(row.place),
        attendee: text(row.attendee),
        caseId: text(row.case_id),
        caseNumber: numberOf(row.case_number),
        isTest: row.is_test === true,
        cnj: text(row.cnj) ?? "",
        court: text(row.court) ?? "",
        lawsuitId: text(row.lawsuit_id),
        changedAt: text(row.changed_at),
        people: ids(row.people),
      },
    ];
  });
  const sessions = list(answer.sessions).flatMap((row): AgendaSession[] => {
    const id = text(row.id);
    const startsOn = dayOf(row.starts_on);
    if (!id || !startsOn || (row.kind !== "virtual" && row.kind !== "presencial")) return [];
    return [
      {
        id,
        kind: row.kind,
        startsOn,
        startsAt: hourOf(row.starts_at),
        limitOn: dayOf(row.limit_on),
        limitHour: hourOf(row.limit_hour),
        oral: oneOf(["pending", "registered", "declined"] as const, row.oral, "pending"),
        caseId: text(row.case_id),
        caseNumber: numberOf(row.case_number),
        isTest: row.is_test === true,
        cnj: text(row.cnj) ?? "",
        court: text(row.court) ?? "",
        lawsuitId: text(row.lawsuit_id),
        changedAt: text(row.changed_at),
        people: ids(row.people),
      },
    ];
  });
  return {
    deadlines,
    hearings,
    sessions,
    publications: readPublications(answer.publications),
    meetings: readMeetings(answer.meetings),
    tasks: readTasks(answer.tasks),
    content: readContentPieces(answer.content),
    courtDays: readCourtDays(answer.court_days),
    courtPlaces: readCourtPlaces(answer.court_places),
  };
}

function readPublications(raw: unknown): AgendaPublication[] {
  return list(raw).flatMap((row): AgendaPublication[] => {
    const id = text(row.id);
    const availableOn = dayOf(row.available_on);
    if (!id || !availableOn) return [];
    return [
      {
        id,
        availableOn,
        court: text(row.court) ?? "",
        cnj: text(row.cnj) ?? "",
        kind: text(row.kind) ?? "",
        documentType: text(row.document_type),
        category: (PUBLICATION_CATEGORIES as readonly unknown[]).includes(row.category)
          ? (row.category as PublicationCategory)
          : null,
        ackOwed: row.ack_owed === true,
        caseId: text(row.case_id),
        caseNumber: numberOf(row.case_number),
        isTest: row.is_test === true,
      },
    ];
  });
}

function readMeetings(raw: unknown): AgendaMeeting[] {
  return list(raw).flatMap((row): AgendaMeeting[] => {
    const id = text(row.id);
    const startsAt = moment(row.starts_at);
    if (!id || !startsAt || (row.status !== "scheduled" && row.status !== "done")) return [];
    return [
      {
        id,
        status: row.status,
        outcome: (["seguir", "remarcar", "faltou"] as const).includes(row.outcome as "seguir")
          ? (row.outcome as AgendaMeeting["outcome"])
          : null,
        startsAt,
        endsAt: moment(row.ends_at) ?? startsAt,
        mode: oneOf(["call", "video", "office"] as const, row.mode, "call"),
        timeZone: "America/Sao_Paulo",
        contact: text(row.contact) ?? "",
        conversationId: text(row.conversation_id),
        caseId: text(row.case_id),
        caseNumber: numberOf(row.case_number),
        isTest: row.is_test === true,
        changedAt: text(row.changed_at),
        people: ids(row.people),
        areas: list(row.areas).flatMap((area) => {
          const id = text(area.id);
          const name = text(area.name);
          return id && name ? [{ id, name }] : [];
        }),
      },
    ];
  });
}

function readTasks(raw: unknown): AgendaTask[] {
  return list(raw).flatMap((row): AgendaTask[] => {
    const id = text(row.id);
    const day = dayOf(row.day);
    if (!id || !day) return [];
    return [
      {
        id,
        title: text(row.title) ?? "",
        day,
        done: row.done === true,
        caseId: text(row.case_id),
        caseNumber: numberOf(row.case_number),
        isTest: row.is_test === true,
        changedAt: text(row.changed_at),
        people: ids(row.people),
      },
    ];
  });
}

const CONTENT_STATUSES = ["em_fila", "produzindo", "em_validacao", "aguardando", "publicado"] as const;

function readContentPieces(raw: unknown): AgendaContent[] {
  return list(raw).flatMap((row): AgendaContent[] => {
    const id = text(row.id);
    const day = dayOf(row.day);
    const status = CONTENT_STATUSES.find((one) => one === row.status);
    if (!id || !day || !status) return [];
    return [
      { id, title: text(row.title) ?? "", day, status, areaName: text(row.area_name), changedAt: text(row.changed_at) },
    ];
  });
}

function readCourtDays(raw: unknown): CourtDay[] {
  return list(raw).flatMap((row): CourtDay[] => {
    const court = text(row.court);
    const label = text(row.label);
    const day = dayOf(row.day);
    if (!court || !label || !day || (row.kind !== "closed" && row.kind !== "suspended")) return [];
    return [
      {
        court,
        day,
        kind: row.kind,
        label,
        proceedingKinds: words(row.proceeding_kinds),
        systems: words(row.systems),
        comarcas: words(row.comarcas),
      },
    ];
  });
}

function readCourtPlaces(raw: unknown): CourtPlace[] {
  return list(raw).flatMap((row): CourtPlace[] => {
    const court = text(row.court);
    if (!court) return [];
    return [{ court, kind: text(row.kind), system: text(row.system), comarca: text(row.comarca) }];
  });
}

// ---------- Days ----------

const toNumber = (day: string): number =>
  Date.UTC(+day.slice(0, 4), +day.slice(5, 7) - 1, +day.slice(8, 10)) / 86_400_000;
const toDay = (number: number): string => new Date(number * 86_400_000).toISOString().slice(0, 10);

export const addDays = (day: string, days: number): string => toDay(toNumber(day) + days);
/** 0 is Sunday. */
export const weekdayNumber = (day: string): number => new Date(toNumber(day) * 86_400_000).getUTCDay();
export const isBusinessDay = (day: string): boolean => {
  const weekday = weekdayNumber(day);
  return weekday !== 0 && weekday !== 6 && nationalHoliday(day) === null;
};

/** The Monday of a day's week. */
export const weekStart = (day: string): string => addDays(day, -((weekdayNumber(day) + 6) % 7));

/** The days of a week, Monday first. */
export const weekDays = (day: string): string[] =>
  Array.from({ length: 7 }, (_, index) => addDays(weekStart(day), index));

/** The grid of a month: six weeks from the Monday on or before its first day. */
export function monthGrid(day: string): string[] {
  const first = `${day.slice(0, 7)}-01`;
  return Array.from({ length: 42 }, (_, index) => addDays(weekStart(first), index));
}

export const AGENDA_MODES = ["lista", "dia", "semana", "mes"] as const;
export type AgendaMode = (typeof AGENDA_MODES)[number];
export type CalendarMode = Exclude<AgendaMode, "lista">;
export const isAgendaMode = (value: unknown): value is AgendaMode =>
  (AGENDA_MODES as readonly unknown[]).includes(value);

/** The days a mode shows around a day: one, a week, or the six weeks of a month's grid. */
export function rangeOf(mode: CalendarMode, day: string): { from: string; to: string } {
  if (mode === "dia") return { from: day, to: day };
  if (mode === "semana") return { from: weekStart(day), to: addDays(weekStart(day), 6) };
  const grid = monthGrid(day);
  return { from: grid[0]!, to: grid[grid.length - 1]! };
}

/** The day a mode moves to, back or forward. */
export function stepOf(mode: CalendarMode, day: string, direction: 1 | -1): string {
  if (mode === "dia") return addDays(day, direction);
  if (mode === "semana") return addDays(day, 7 * direction);
  const year = +day.slice(0, 4);
  const month = +day.slice(5, 7) - 1 + direction;
  return new Date(Date.UTC(year, month, 1)).toISOString().slice(0, 10);
}

/** A moment's day and hour in a zone ("2026-11-12", "14:30"). */
export function localOf(at: string, timeZone: string): { day: string; time: string } {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(at));
  const of = (type: string) => parts.find((part) => part.type === type)?.value ?? "00";
  return { day: `${of("year")}-${of("month")}-${of("day")}`, time: `${of("hour")}:${of("minute")}` };
}

/** Today in Brasília. */
export const todayInBrasilia = (now: Date): string => localOf(now.toISOString(), "America/Sao_Paulo").day;

// ---------- Entries ----------

export type AgendaEntry =
  | { kind: "fatal"; day: string; deadline: AgendaDeadline }
  | { kind: "internal"; day: string; deadline: AgendaDeadline }
  | { kind: "hearing"; day: string; time: string; hearing: AgendaHearing }
  | { kind: "oral"; day: string; time: string | null; session: AgendaSession }
  | { kind: "session"; day: string; time: string | null; session: AgendaSession };

const ORDER: Record<AgendaEntry["kind"], number> = { fatal: 0, oral: 1, hearing: 2, session: 3, internal: 4 };

/** The hour an entry is at, when it has one. */
export const entryTime = (entry: AgendaEntry): string | null =>
  entry.kind === "hearing" || entry.kind === "oral" || entry.kind === "session" ? entry.time : null;

/** Whose items an agenda shows: everybody's, or one person's (who answers for it). */
export type AgendaPerson = { kind: "all" } | { kind: "person"; id: string };

export const entryId = (entry: AgendaEntry): string =>
  entry.kind === "hearing"
    ? `hearing:${entry.hearing.id}`
    : entry.kind === "oral" || entry.kind === "session"
      ? `${entry.kind}:${entry.session.id}`
      : `${entry.kind}:${entry.deadline.id}`;

/**
 * The entries of the days from `from` to `to`, of one person or everybody: each deadline on its fatal day and on its
 * internal day, each hearing on its own day in its zone (a cancelled one too, said so), each session of judgment on
 * its day and, while the firm has not said whether it argues, on the last day to register. The fatal ones first in a
 * day, then the limits to register, the hearings and the sessions by their hour, then the internal ones.
 */
export function agendaEntries(items: AgendaItems, person: AgendaPerson, from: string, to: string): AgendaEntry[] {
  const mine = (people: readonly string[]) => person.kind === "all" || people.includes(person.id);
  const within = (day: string) => day >= from && day <= to;
  const entries: AgendaEntry[] = [];
  for (const deadline of items.deadlines) {
    if (!mine(deadline.people)) continue;
    if (within(deadline.day)) entries.push({ kind: "fatal", day: deadline.day, deadline });
    if (deadline.internalOn && deadline.internalOn !== deadline.day && within(deadline.internalOn)) {
      entries.push({ kind: "internal", day: deadline.internalOn, deadline });
    }
  }
  for (const hearing of items.hearings) {
    if (!mine(hearing.people)) continue;
    const local = localOf(hearing.startsAt, hearing.timeZone);
    if (within(local.day)) entries.push({ kind: "hearing", day: local.day, time: local.time, hearing });
  }
  for (const session of items.sessions) {
    if (!mine(session.people)) continue;
    if (within(session.startsOn)) {
      entries.push({ kind: "session", day: session.startsOn, time: session.startsAt, session });
    }
    if (session.limitOn && session.oral === "pending" && within(session.limitOn)) {
      entries.push({ kind: "oral", day: session.limitOn, time: session.limitHour, session });
    }
  }
  return entries.sort(
    (a, b) =>
      a.day.localeCompare(b.day) ||
      ORDER[a.kind] - ORDER[b.kind] ||
      (entryTime(a) ?? "").localeCompare(entryTime(b) ?? "") ||
      entryId(a).localeCompare(entryId(b)),
  );
}

/** The case and the lawsuit of an entry, whatever its kind. */
export function entryCase(entry: AgendaEntry): {
  caseId: string | null;
  caseNumber: number | null;
  isTest: boolean;
  cnj: string;
} {
  const item =
    entry.kind === "hearing"
      ? entry.hearing
      : entry.kind === "oral" || entry.kind === "session"
        ? entry.session
        : entry.deadline;
  return { caseId: item.caseId, caseNumber: item.caseNumber, isTest: item.isTest, cnj: item.cnj };
}

/** A hearing that is not to be held: cancelled. */
export const hearingCancelled = (hearing: Pick<AgendaHearing, "status">): boolean => hearing.status === "cancelled";

// ---------- What an e-mail or a calendar link says ----------

/** The case as an outsider reads it: its number, never a client's name. */
export const caseWords = (caseNumber: number | null, say: Say): string | null =>
  caseNumber !== null ? say("outside.case", { number: caseNumber }) : null;

/** What an item is called outside the firm's own screens: the act's name, or "Prazo"; the hearing's kind; the session's. */
export function outsideName(entry: AgendaEntry, say: Say): string {
  if (entry.kind === "hearing") return say(`outside.hearing.${entry.hearing.kind}`);
  if (entry.kind === "session") return say(`outside.session.${entry.session.kind}`);
  if (entry.kind === "oral") return say("outside.oral");
  const act = entry.deadline.actName ?? say("outside.deadline");
  return say(entry.kind === "fatal" ? "outside.fatal" : "outside.internal", { act });
}

/** The zone of a hearing in words, when it is not Brasília's. */
export function zoneWords(timeZone: string, say: Say): string | null {
  if (timeZone === "America/Sao_Paulo") return null;
  const city = timeZone.split("/").pop()?.replace(/_/gu, " ") ?? timeZone;
  return say("outside.zone", { city });
}

// ---------- The e-mail of the morning ----------

export interface DigestLine {
  kind: AgendaEntry["kind"];
  name: string;
  caseWords: string | null;
  cnj: string;
  day: string;
  /** The hour of a hearing, a session or a limit to register, and a hearing's zone when not Brasília's. */
  time: string | null;
  zone: string | null;
  cancelled: boolean;
  /** Changed in the day before the e-mail. */
  changed: boolean;
  caseId: string | null;
}

export interface Digest {
  today: DigestLine[];
  next: DigestLine[];
}

/**
 * What a person's e-mail of a day says (TR-044): the fatal and the internal deadlines and the hearings of the day, and
 * those of the next 48 hours, with what changed in the day before. Of the whole firm for who reads it whole, else of
 * what the person answers for; the test cases out. Empty when there is nothing: then no e-mail goes.
 */
export function digestFor(
  items: AgendaItems,
  person: { userId: string; wholeFirm: boolean },
  today: string,
  now: Date,
  say: Say,
): Digest {
  const who: AgendaPerson = person.wholeFirm ? { kind: "all" } : { kind: "person", id: person.userId };
  const since = now.getTime() - 24 * 60 * 60 * 1000;
  const real: AgendaItems = {
    ...items,
    deadlines: items.deadlines.filter((deadline) => !deadline.isTest),
    hearings: items.hearings.filter((hearing) => !hearing.isTest),
    sessions: items.sessions.filter((session) => !session.isTest),
  };
  const lineOf = (entry: AgendaEntry): DigestLine => {
    const of =
      entry.kind === "hearing"
        ? entry.hearing
        : entry.kind === "oral" || entry.kind === "session"
          ? entry.session
          : entry.deadline;
    return {
      kind: entry.kind,
      name: outsideName(entry, say),
      caseWords: caseWords(of.caseNumber, say),
      cnj: of.cnj,
      day: entry.day,
      time: entryTime(entry),
      zone: entry.kind === "hearing" ? zoneWords(entry.hearing.timeZone, say) : null,
      cancelled: entry.kind === "hearing" && hearingCancelled(entry.hearing),
      changed: of.changedAt !== null && Date.parse(of.changedAt) >= since,
      caseId: of.caseId,
    };
  };
  // A hearing cancelled is said only when it changed in the day before: else it is no news.
  const news = (entry: AgendaEntry) =>
    entry.kind !== "hearing" || !hearingCancelled(entry.hearing) || lineOf(entry).changed;
  return {
    today: agendaEntries(real, who, today, today).filter(news).map(lineOf),
    next: agendaEntries(real, who, addDays(today, 1), addDays(today, 2)).filter(news).map(lineOf),
  };
}

export const digestEmpty = (digest: Digest): boolean => digest.today.length === 0 && digest.next.length === 0;

/**
 * Where a moment stands for the e-mail of the morning (docs/PLANO.md 4.5, work.morning_email): its day of Brasília,
 * and `window` from seven o'clock to noon of a business day, `after` past it the same day (what was not sent is
 * recorded as skipped), `before` earlier, `off` on a day with no e-mail.
 */
export function morningPhase(now: Date): { day: string; phase: "off" | "before" | "window" | "after" } {
  const local = localOf(now.toISOString(), "America/Sao_Paulo");
  if (!isBusinessDay(local.day)) return { day: local.day, phase: "off" };
  const hour = Number.parseInt(local.time.slice(0, 2), 10);
  return { day: local.day, phase: hour < 7 ? "before" : hour < 12 ? "window" : "after" };
}
