// The Agenda's pure rules (parity TR-040, TR-044 to TR-046; carried from the old lib/agenda tests): the internal day
// beside the fatal one, each item on its day in its zone, whose it is, the e-mail of the morning, its window, the
// calendar link, the calendars, the bands of the days with no deadline and what the address keeps. Every person, case
// and number here is invented; the lawsuits' numbers are of 2099.
import { describe, expect, it } from "vitest";
import {
  agendaEntries,
  digestEmpty,
  digestFor,
  internalDayOf,
  localOf,
  monthGrid,
  morningPhase,
  rangeOf,
  readAgendaItems,
  stepOf,
  weekDays,
} from "./agenda.ts";
import {
  agendaBands,
  agendaPlaceAddress,
  calendarItems,
  itemLanes,
  meetingAreaName,
  meetingsOfAreaAddress,
  modeOf,
  readCalendarsOff,
  readDay,
  readMeetingArea,
  readPeopleOff,
  visibleItems,
} from "./calendars.ts";
import { agendaEvents, foldLine, writeIcs } from "./ics.ts";
import { itemCaseLine, itemNotes, itemTitle } from "./look.ts";
import { dayWords, lineWords, say } from "./words.ts";

const ANA = "a1000000-0000-4000-8000-000000000001";
const CAIO = "a1000000-0000-4000-8000-000000000002";
const FAMILIA = "a2000000-0000-4000-8000-000000000001";
const TRABALHISTA = "a2000000-0000-4000-8000-000000000002";
const CNJ = "00000018820998090001";

const raw = {
  deadlines: [
    {
      id: "d1",
      act: "replica",
      act_name: "Réplica",
      title: "Réplica de Maria Teste",
      status: "open",
      day: "2026-11-23",
      due_on: "2026-11-23",
      internal_on: null,
      starts_on: "2026-11-02",
      skipped: [],
      internal_days: 2,
      case_id: "c1",
      case_number: 12,
      is_test: false,
      cnj: CNJ,
      court: "TJGO",
      changed_at: "2026-11-09T12:00:00Z",
      people: [CAIO],
    },
    {
      id: "d2",
      act: null,
      act_name: null,
      title: "Manifestação",
      status: "done",
      day: "2026-11-24",
      people: [CAIO],
    },
    {
      id: "d3",
      act: null,
      act_name: null,
      title: "Recurso de João Teste",
      status: "to_confirm",
      day: "2026-11-10",
      due_on: "2026-11-10",
      internal_on: "2026-11-06",
      starts_on: null,
      skipped: [],
      internal_days: 2,
      case_id: "c2",
      case_number: 13,
      is_test: true,
      cnj: CNJ,
      court: "TJGO",
      changed_at: null,
      people: [ANA],
    },
  ],
  hearings: [
    {
      id: "h1",
      kind: "conciliacao",
      mode: "videoconferencia",
      status: "scheduled",
      // 23:30 of the 11th in Manaus.
      starts_at: "2026-11-12T03:30:00Z",
      zone: "America/Manaus",
      attendee: "Ana Teste",
      case_id: "c1",
      case_number: 12,
      is_test: false,
      cnj: CNJ,
      court: "TJAM",
      changed_at: "2026-11-01T12:00:00Z",
      people: [ANA, CAIO],
    },
    {
      id: "h2",
      kind: "una",
      mode: "presencial",
      status: "cancelled",
      starts_at: "2026-11-12T13:00:00Z",
      zone: "America/Sao_Paulo",
      case_id: "c1",
      case_number: 12,
      is_test: false,
      cnj: CNJ,
      court: "TJGO",
      changed_at: "2026-11-11T12:00:00Z",
      people: [CAIO],
    },
  ],
  sessions: [
    {
      id: "s1",
      kind: "virtual",
      starts_on: "2026-11-25",
      starts_at: null,
      limit_on: "2026-11-24",
      limit_hour: "10:00",
      oral: "pending",
      case_id: "c1",
      case_number: 12,
      is_test: false,
      cnj: CNJ,
      court: "TJGO",
      changed_at: "2026-11-12T10:00:00Z",
      people: [ANA],
    },
  ],
  publications: [
    {
      id: "p1",
      available_on: "2026-11-11",
      court: "TJGO",
      cnj: CNJ,
      kind: "Intimação",
      document_type: "Despacho",
      category: null,
      ack_owed: false,
      case_id: null,
      case_number: null,
      is_test: false,
    },
  ],
  meetings: [
    {
      id: "m1",
      status: "scheduled",
      outcome: null,
      starts_at: "2026-11-11T13:00:00Z",
      ends_at: "2026-11-11T13:45:00Z",
      mode: "video",
      contact: "Maria Teste",
      conversation_id: "conv1",
      case_id: null,
      case_number: null,
      is_test: false,
      people: [CAIO],
      areas: [
        { id: FAMILIA, name: "Família" },
        { id: "x", name: "" },
      ],
    },
    { id: "m2", status: "cancelled", starts_at: "2026-11-11T15:00:00Z" },
  ],
  court_days: [
    { court: "TJGO", day: "2026-11-16", kind: "closed", label: "Feriado municipal", comarcas: ["Anápolis"] },
    { court: "TJGO", day: "2026-11-17", kind: "closed", label: "Feriado municipal", comarcas: ["Goiânia"] },
    { court: "TJSP", day: "2026-11-18", kind: "suspended", label: "Suspensão dos prazos" },
  ],
  court_places: [{ court: "TJGO", kind: "juizado", system: "projudi", comarca: "Anápolis" }],
};

describe("the internal deadline beside the fatal one", () => {
  it("comes the firm's business days before the fatal one, over the days its count saw", () => {
    // Due on Monday 2026-11-23: the 20th is a national holiday, so two business days before is the 18th.
    const base = { day: "2026-11-23", dueOn: "2026-11-23", internalOn: null, startsOn: "2026-11-02", skipped: [] };
    expect(internalDayOf({ ...base, days: 2 })).toBe("2026-11-18");
    expect(internalDayOf({ ...base, days: 0 })).toBeNull();
    // A deadline confirmed on another day counts back from the day it is kept to.
    expect(internalDayOf({ ...base, day: "2026-11-25", days: 2 })).toBe("2026-11-23");
    // With no count at hand, the day kept at the count, only while the fatal day is the rule's.
    expect(internalDayOf({ ...base, startsOn: null, internalOn: "2026-11-19", days: 2 })).toBe("2026-11-19");
    expect(internalDayOf({ ...base, startsOn: null, internalOn: "2026-11-19", day: "2026-11-30", days: 2 })).toBeNull();
  });

  it("reads only the deadlines still to keep, each with its internal day", () => {
    const items = readAgendaItems(raw);
    expect(items.deadlines.map((item) => [item.id, item.internalOn])).toEqual([
      ["d1", "2026-11-18"],
      ["d3", "2026-11-06"],
    ]);
    expect(items.hearings.map((item) => item.id)).toEqual(["h1", "h2"]);
    expect(items.meetings.map((item) => item.id)).toEqual(["m1"]);
  });
});

describe("the days of the agenda", () => {
  it("puts a hearing on its own day in its zone, and each deadline on its fatal and internal days", () => {
    expect(localOf("2026-11-12T03:30:00Z", "America/Manaus")).toEqual({ day: "2026-11-11", time: "23:30" });
    const entries = agendaEntries(readAgendaItems(raw), { kind: "all" }, "2026-11-01", "2026-11-30");
    expect(entries.map((entry) => `${entry.day} ${entry.kind}`)).toEqual([
      "2026-11-06 internal",
      "2026-11-10 fatal",
      "2026-11-11 hearing",
      "2026-11-12 hearing",
      "2026-11-18 internal",
      "2026-11-23 fatal",
      "2026-11-24 oral",
      "2026-11-25 session",
    ]);
  });

  it("shows one person what they answer for, and drops the limit once the firm said", () => {
    const items = readAgendaItems(raw);
    const ana = agendaEntries(items, { kind: "person", id: ANA }, "2026-11-01", "2026-11-30");
    expect(ana.map((entry) => `${entry.day} ${entry.kind}`)).toEqual([
      "2026-11-06 internal",
      "2026-11-10 fatal",
      "2026-11-11 hearing",
      "2026-11-24 oral",
      "2026-11-25 session",
    ]);
    const said = { ...items, sessions: items.sessions.map((s) => ({ ...s, oral: "registered" as const })) };
    expect(agendaEntries(said, { kind: "person", id: ANA }, "2026-11-24", "2026-11-25").map((e) => e.kind)).toEqual([
      "session",
    ]);
  });

  it("draws a week from Monday and a month in six weeks, and moves by each", () => {
    expect(weekDays("2026-11-12")[0]).toBe("2026-11-09");
    const grid = monthGrid("2026-11-12");
    expect(grid).toHaveLength(42);
    expect(grid[0]).toBe("2026-10-26");
    expect(rangeOf("semana", "2026-11-12")).toEqual({ from: "2026-11-09", to: "2026-11-15" });
    expect(stepOf("mes", "2026-12-31", 1)).toBe("2027-01-01");
    expect(stepOf("mes", "2026-01-15", -1)).toBe("2025-12-01");
    expect(stepOf("semana", "2026-11-12", -1)).toBe("2026-11-05");
  });
});

describe("the e-mail of the morning", () => {
  it("says a person's items of the day and of the next 48 hours, never a typed title nor a test case", () => {
    const items = readAgendaItems(raw);
    const digest = digestFor(
      items,
      { userId: CAIO, wholeFirm: false },
      "2026-11-10",
      new Date("2026-11-11T10:00:00Z"),
      say,
    );
    expect(digest.today).toEqual([]);
    expect(digest.next.map((line) => [line.day, line.kind, line.name, line.cancelled, line.changed])).toEqual([
      ["2026-11-11", "hearing", "Audiência de conciliação", false, false],
      ["2026-11-12", "hearing", "Audiência una", true, true],
    ]);
    // Ana's deadline of the 10th is of a test case: left out.
    const ana = digestFor(
      items,
      { userId: ANA, wholeFirm: false },
      "2026-11-10",
      new Date("2026-11-10T10:00:00Z"),
      say,
    );
    expect(ana.today).toEqual([]);
    const firm = digestFor(
      items,
      { userId: ANA, wholeFirm: true },
      "2026-11-23",
      new Date("2026-11-23T10:00:00Z"),
      say,
    );
    expect(firm.today.map((line) => line.name)).toEqual(["Prazo fatal: Réplica"]);
    expect(JSON.stringify(firm)).not.toContain("Maria");
  });

  it("writes each line with the act, the case and the lawsuit's number, and when", () => {
    const items = readAgendaItems(raw);
    const digest = digestFor(
      items,
      { userId: CAIO, wholeFirm: false },
      "2026-11-10",
      new Date("2026-11-10T10:00:00Z"),
      say,
    );
    expect(lineWords(digest.next[0]!, "2026-11-10", "https://onejur.test")).toEqual({
      text: "Audiência de conciliação · Caso 12 · processo 0000001-88.2099.8.09.0001 · amanhã às 23:30 (horário de Manaus)",
      url: "https://onejur.test/casos/c1",
      changed: false,
    });
    expect(dayWords("2026-11-10")).toBe("terça-feira, 10 de novembro");
  });

  it("says nothing to who has nothing", () => {
    const items = readAgendaItems(raw);
    expect(digestEmpty(digestFor(items, { userId: "ninguem", wholeFirm: false }, "2026-11-10", new Date(), say))).toBe(
      true,
    );
  });

  it("goes from seven to noon of a business morning of Brasília, and is skipped past it", () => {
    expect(morningPhase(new Date("2026-11-10T11:00:00Z"))).toEqual({ day: "2026-11-10", phase: "window" });
    expect(morningPhase(new Date("2026-11-10T09:00:00Z")).phase).toBe("before");
    expect(morningPhase(new Date("2026-11-10T16:00:00Z")).phase).toBe("after");
    // Friday the 20th of November is a national holiday; the 21st a Saturday.
    expect(morningPhase(new Date("2026-11-20T11:00:00Z")).phase).toBe("off");
    expect(morningPhase(new Date("2026-11-21T11:00:00Z")).phase).toBe("off");
  });
});

describe("the calendar link", () => {
  it("writes whole days, moments in UTC, a cancelled hearing as cancelled, and no typed title", () => {
    const events = agendaEvents(
      readAgendaItems(raw),
      { kind: "person", id: CAIO },
      { from: "2026-11-01", to: "2026-11-30" },
      "https://onejur.test",
      new Date("2026-11-10T12:00:00Z"),
      say,
    );
    const file = writeIcs("OneJur · Agenda", events);
    expect(file.startsWith("BEGIN:VCALENDAR\r\n")).toBe(true);
    expect(file).toContain("DTSTART;VALUE=DATE:20261123\r\nDTEND;VALUE=DATE:20261124");
    expect(file).toContain("SUMMARY:Prazo fatal: Réplica · Caso 12");
    expect(file).toContain("SUMMARY:Prazo interno: Réplica · Caso 12");
    expect(file).toContain("DTSTART:20261112T033000Z\r\nDTEND:20261112T043000Z");
    expect(file).toContain("STATUS:CANCELLED");
    expect(file).not.toContain("Maria");
    expect(file.split("\r\n").every((line) => new TextEncoder().encode(line).length <= 75)).toBe(true);
  });

  it("escapes what the format reserves and folds long lines without splitting a character", () => {
    expect(writeIcs("A; B, C", [])).toContain("X-WR-CALNAME:A\\; B\\, C");
    const long = `SUMMARY:${"ã".repeat(60)}`;
    const folded = foldLine(long);
    expect(folded.split("\r\n ").join("")).toBe(long);
    expect(folded.split("\r\n").every((line) => new TextEncoder().encode(line).length <= 75)).toBe(true);
  });
});

describe("the calendars", () => {
  const items = readAgendaItems(raw);
  const all = calendarItems(items, "2026-10-26", "2026-12-06", "2026-11-20");

  it("puts each item in its calendar, the meeting at its hour in Brasília and the publication on its day", () => {
    const on11 = all.filter((item) => item.day === "2026-11-11").map((item) => [item.calendar, item.time]);
    expect(on11).toEqual([
      ["reunioes", "10:00"],
      ["audiencias", "23:30"],
      ["publicacoes", null],
    ]);
  });

  it("marks a fatal deadline past its day as overdue, never one to come nor an internal one", () => {
    expect(all.filter((item) => item.overdue).map((item) => item.id)).toEqual(["fatal:d3"]);
  });

  it("keeps the whole firm's items whatever person is off, and hides a calendar switched off", () => {
    const noCaio = visibleItems(all, new Set(), new Set([CAIO]));
    expect(noCaio.some((item) => item.id === "meeting:m1")).toBe(false);
    expect(noCaio.some((item) => item.id === "hearing:h2")).toBe(false);
    expect(noCaio.some((item) => item.id === "hearing:h1")).toBe(true);
    expect(noCaio.some((item) => item.id === "fatal:d1")).toBe(true);
    expect(visibleItems(all, new Set(["prazos"]), new Set()).some((item) => item.calendar === "prazos")).toBe(false);
  });

  it("cuts the meetings by the Funil's area they are of, the other calendars as they are, and names the cut (D37)", () => {
    expect(readAgendaItems(raw).meetings[0]?.areas).toEqual([{ id: FAMILIA, name: "Família" }]);
    const family = visibleItems(all, new Set(), new Set(), FAMILIA);
    expect(family.some((item) => item.id === "meeting:m1")).toBe(true);
    expect(family.some((item) => item.id === "fatal:d1")).toBe(true);
    const labour = visibleItems(all, new Set(), new Set(), TRABALHISTA);
    expect(labour.some((item) => item.calendar === "reunioes")).toBe(false);
    expect(labour.some((item) => item.id === "fatal:d1")).toBe(true);
    expect(meetingAreaName(all, FAMILIA)).toBe("Família");
    expect(meetingAreaName(all, TRABALHISTA)).toBeNull();
    expect(meetingAreaName(all, null)).toBeNull();
  });

  it("puts the Conteúdo's pieces in their calendar, the whole firm's, with their state and no case", () => {
    const withContent = readAgendaItems({
      ...raw,
      content: [
        { id: "p1", title: "Divórcio consensual", day: "2026-11-12", status: "em_validacao", area_name: "Família" },
        { id: "p2", title: "Guarda compartilhada", day: "2026-11-13", status: "publicado", area_name: null },
        { id: "p3", title: "Uma ideia", day: "2026-11-14", status: "ideia" },
        { id: "p4", title: "Sem dia", day: null, status: "em_fila" },
      ],
    });
    const pieces = calendarItems(withContent, "2026-11-01", "2026-11-30", "2026-11-20").filter(
      (item) => item.calendar === "conteudo",
    );
    expect(pieces.map((item) => [item.id, item.day, item.people])).toEqual([
      ["content:p1", "2026-11-12", []],
      ["content:p2", "2026-11-13", []],
    ]);
    const w = (key: string) => `[${key}]`;
    expect(itemTitle(pieces[0]!, w)).toBe("Divórcio consensual");
    expect(itemNotes(pieces[0]!, w)).toEqual(["[cal.content_status.em_validacao]", "Família"]);
    expect(itemNotes(pieces[1]!, w)).toEqual(["[cal.content_status.publicado]"]);
    expect(itemCaseLine(pieces[0]!, w)).toBe("");
    expect(visibleItems(pieces, new Set(), new Set([ANA, CAIO]))).toHaveLength(2);
    expect(visibleItems(pieces, new Set(["conteudo"]), new Set())).toHaveLength(0);
  });

  it("stands side by side only what meets in time", () => {
    const at = (id: string, time: string) => ({ ...all.find((item) => item.id === "hearing:h1")!, id, time });
    const lanes = itemLanes([at("a", "10:00"), at("b", "10:30"), at("c", "14:00")]);
    expect(lanes.get("a")).toEqual({ lane: 0, lanes: 2 });
    expect(lanes.get("b")).toEqual({ lane: 1, lanes: 2 });
    expect(lanes.get("c")).toEqual({ lane: 0, lanes: 1 });
  });

  it("draws a court's day only where it touches a lawsuit of the firm, and the national holidays", () => {
    const bands = agendaBands(items, "2026-11-01", "2026-11-30");
    expect(bands.map((band) => [band.kind, band.from, band.label])).toEqual([
      ["holiday", "2026-11-02", "Finados"],
      ["holiday", "2026-11-15", "Proclamação da República"],
      ["closed", "2026-11-16", "Feriado municipal"],
      ["holiday", "2026-11-20", "Dia Nacional de Zumbi e da Consciência Negra"],
    ]);
    const december = agendaBands(items, "2026-12-15", "2026-12-31");
    expect(december.find((band) => band.kind === "suspension")).toMatchObject({
      from: "2026-12-20",
      until: "2027-01-20",
    });
  });

  it("keeps the way, the day and what is off in the address, and opens on the list unless a way is asked", () => {
    expect(modeOf(null)).toBe("lista");
    expect(modeOf("mes")).toBe("mes");
    expect(readDay("2026-02-30")).toBeNull();
    expect(readCalendarsOff("recesso,nada,prazos")).toEqual(["recesso", "prazos"]);
    expect(readPeopleOff(`${ANA},x`)).toEqual([ANA]);
    expect(
      agendaPlaceAddress(
        { mode: "semana", day: "2026-11-12", calendarsOff: ["recesso", "prazos"], peopleOff: [CAIO] },
        "2026-11-10",
      ),
    ).toBe(`/agenda?modo=semana&dia=2026-11-12&desligar=prazos%2Crecesso&sem=${CAIO}`);
    expect(agendaPlaceAddress({ mode: "mes", day: "2026-11-10", calendarsOff: [], peopleOff: [] }, "2026-11-10")).toBe(
      "/agenda?modo=mes",
    );
  });

  it("opens a month on a Funil's area's meetings alone, and keeps the area in the address (D37)", () => {
    expect(readMeetingArea(FAMILIA)).toBe(FAMILIA);
    expect(readMeetingArea("família")).toBeNull();
    expect(readMeetingArea(undefined)).toBeNull();
    expect(meetingsOfAreaAddress(FAMILIA, "2026-10", "2026-11-10")).toBe(
      `/agenda?modo=mes&dia=2026-10-01&desligar=prazos%2Caudiencias%2Cpublicacoes%2Ctarefas%2Cconteudo%2Crecesso&area=${FAMILIA}`,
    );
    expect(meetingsOfAreaAddress(FAMILIA, "2026-11", "2026-11-10")).toBe(
      `/agenda?modo=mes&desligar=prazos%2Caudiencias%2Cpublicacoes%2Ctarefas%2Cconteudo%2Crecesso&area=${FAMILIA}`,
    );
    expect(
      agendaPlaceAddress({ mode: "lista", day: null, calendarsOff: [], peopleOff: [], area: FAMILIA }, "2026-11-10"),
    ).toBe("/agenda");
  });
});
