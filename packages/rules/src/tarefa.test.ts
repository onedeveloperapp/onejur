import assert from "node:assert/strict";
import { describe, it } from "node:test";

import type { CourtCalendar, DeadlinePlace } from "./deadlines.ts";
import { courtDayOff } from "./deadlines.ts";
import {
  popDays,
  popOffsetCode,
  popReadingOf,
  popCountsBefore,
  popStepsProblem,
  popTaskDay,
  readPopOffset,
  TASK_LIMITS,
  TASK_RULE_VERSION,
  taskProposalOf,
  type PopEvent,
  type PopOffset,
  type PopStep,
} from "./tarefa.ts";

const EMPTY: CourtCalendar = { years: [], days: [] };
const NOWHERE: DeadlinePlace = { proceedingKind: null, system: null, comarca: null };
const SAO_PAULO: DeadlinePlace = { proceedingKind: "juizado", system: "eproc", comarca: "São Paulo" };
const CLOSED_IN_SAO_PAULO: CourtCalendar = {
  years: [{ year: 2026, allComarcas: false, comarcas: ["São Paulo"] }],
  days: [
    {
      day: "2026-12-08",
      kind: "closed",
      label: "Nossa Senhora da Conceição",
      proceedingKinds: [],
      systems: [],
      comarcas: ["São Paulo"],
    },
    {
      day: "2026-12-09",
      kind: "partial",
      label: "Expediente a partir das 12h",
      proceedingKinds: [],
      systems: [],
      comarcas: [],
    },
  ],
};

// A deadline whose term starts on Thursday 2026-12-03 and ends on Tuesday 2026-12-15.
const REPLICA: PopEvent = { startsOn: "2026-12-03", endsOn: "2026-12-15" };
const offset = (code: string): PopOffset => {
  const read = readPopOffset(code);
  assert.ok(read, code);
  return read;
};
const dayOf = (
  event: PopEvent,
  code: string,
  calendar: CourtCalendar = EMPTY,
  place: DeadlinePlace = NOWHERE,
): string => {
  const outcome = popTaskDay(event, offset(code), calendar, place);
  assert.ok(outcome.ok, code);
  return outcome.result.day;
};

describe("the code of a POP's offset", () => {
  it("reads D+N, D-N and the working days, and writes them back the same", () => {
    assert.deepEqual(readPopOffset("D+2"), { direction: "after", days: 2, counting: "calendar" });
    assert.deepEqual(readPopOffset("d-3u"), { direction: "before", days: 3, counting: "business" });
    assert.deepEqual(readPopOffset(" D + 1 u "), { direction: "after", days: 1, counting: "business" });
    for (const code of ["D+0", "D-0u", "D+12u", "D-365"]) assert.equal(popOffsetCode(offset(code)), code);
  });

  it("refuses what is no offset", () => {
    for (const code of ["", "D", "D+", "D*2", "2", "D+366", "D-1000u", "D+2x", null, undefined]) {
      assert.equal(readPopOffset(code), null, String(code));
    }
  });
});

describe("the day of a POP's task", () => {
  it("counts calendar days from the start and back from the end", () => {
    assert.equal(dayOf(REPLICA, "D+2"), "2026-12-05");
    assert.equal(dayOf(REPLICA, "D-4"), "2026-12-11");
    assert.equal(dayOf(REPLICA, "D+0"), "2026-12-03");
    assert.equal(dayOf(REPLICA, "D-0"), "2026-12-15");
  });

  it("counts working days past the weekends", () => {
    assert.equal(dayOf(REPLICA, "D+1u"), "2026-12-04");
    assert.equal(dayOf(REPLICA, "D+2u"), "2026-12-07");
    // Back from Tuesday the 15th: Monday the 14th, then Friday the 11th.
    assert.equal(dayOf(REPLICA, "D-1u"), "2026-12-14");
    assert.equal(dayOf(REPLICA, "D-2u"), "2026-12-11");
  });

  it("moves a day off the way the task points when it counts no days", () => {
    const weekend: PopEvent = { startsOn: "2026-12-05", endsOn: "2026-12-05" };
    assert.equal(dayOf(weekend, "D+0u"), "2026-12-07");
    assert.equal(dayOf(weekend, "D-0u"), "2026-12-04");
    const ending: PopEvent = { startsOn: "2026-12-01", endsOn: "2026-12-06" };
    assert.equal(dayOf(ending, "D-0u"), "2026-12-04");
  });

  it("skips the national holidays and says them", () => {
    // Friday 2026-11-20 is the Dia Nacional de Zumbi e da Consciência Negra.
    const outcome = popTaskDay({ startsOn: "2026-11-19", endsOn: "2026-11-30" }, offset("D+1u"), EMPTY, NOWHERE);
    assert.ok(outcome.ok);
    assert.equal(outcome.result.day, "2026-11-23");
    assert.deepEqual(outcome.result.passed, [
      { day: "2026-11-20", label: "Dia Nacional de Zumbi e da Consciência Negra" },
    ]);
  });

  it("skips a day the court was closed at the lawsuit's place, and only there", () => {
    // From Thursday the 3rd: Friday the 4th, Monday the 7th, the 8th closed in São Paulo, Wednesday the 9th.
    assert.equal(dayOf(REPLICA, "D+3u", CLOSED_IN_SAO_PAULO, SAO_PAULO), "2026-12-09");
    assert.equal(
      dayOf(REPLICA, "D+3u", CLOSED_IN_SAO_PAULO, { proceedingKind: "juizado", system: "eproc", comarca: "Campinas" }),
      "2026-12-08",
    );
    // A place not known counts the closure, as the deadlines do.
    assert.equal(dayOf(REPLICA, "D+3u", CLOSED_IN_SAO_PAULO, NOWHERE), "2026-12-09");
  });

  it("counts a day of partial business and a suspension of the terms as working days", () => {
    // From Tuesday the 8th (closed): the 9th, of partial business, is the first working day after it.
    assert.equal(
      dayOf({ startsOn: "2026-12-07", endsOn: "2026-12-20" }, "D+1u", CLOSED_IN_SAO_PAULO, SAO_PAULO),
      "2026-12-09",
    );
    // Inside the year-end suspension (20/12 to 20/01) the firm works: Monday the 21st follows Friday the 18th.
    assert.equal(dayOf({ startsOn: "2026-12-18", endsOn: "2027-01-29" }, "D+1u"), "2026-12-21");
  });

  it("says a task that falls after the event's last day, and puts one that falls before its floor on the floor", () => {
    const short: PopEvent = { startsOn: "2026-12-03", endsOn: "2026-12-04", notBefore: "2026-12-03" };
    const after = popTaskDay(short, offset("D+3"), EMPTY, NOWHERE);
    assert.ok(after.ok);
    assert.equal(after.result.day, "2026-12-06");
    assert.equal(after.result.afterEnd, true);
    const before = popTaskDay(short, offset("D-5u"), EMPTY, NOWHERE);
    assert.ok(before.ok);
    assert.equal(before.result.day, "2026-12-03");
    assert.equal(before.result.moved, true);
    const inside = popTaskDay(REPLICA, offset("D-2u"), EMPTY, NOWHERE);
    assert.ok(inside.ok);
    assert.equal(inside.result.afterEnd, false);
    assert.equal(inside.result.moved, false);
  });

  it("lets the tasks of an event of one day fall before it, never before the day the POP is applied", () => {
    // An admission on Tuesday 2026-12-08, its POP applied on Thursday the 3rd.
    const admission: PopEvent = { startsOn: "2026-12-08", endsOn: "2026-12-08", notBefore: "2026-12-03" };
    assert.equal(dayOf(admission, "D-2u"), "2026-12-04");
    assert.equal(dayOf(admission, "D+1u"), "2026-12-09");
    const late = popTaskDay(admission, offset("D-10"), EMPTY, NOWHERE);
    assert.ok(late.ok);
    assert.equal(late.result.day, "2026-12-03");
    assert.equal(late.result.moved, true);
  });

  it("refuses an event it cannot read and an offset out of bounds", () => {
    assert.deepEqual(popTaskDay({ startsOn: "2026-12-15", endsOn: "2026-12-03" }, offset("D+1"), EMPTY, NOWHERE), {
      ok: false,
      code: "invalid_event",
    });
    assert.deepEqual(popTaskDay({ startsOn: "03/12/2026", endsOn: "2026-12-15" }, offset("D+1"), EMPTY, NOWHERE), {
      ok: false,
      code: "invalid_event",
    });
    assert.deepEqual(popTaskDay({ ...REPLICA, notBefore: "amanhã" }, offset("D+1"), EMPTY, NOWHERE), {
      ok: false,
      code: "invalid_event",
    });
    assert.deepEqual(popTaskDay(REPLICA, { direction: "after", days: 400, counting: "calendar" }, EMPTY, NOWHERE), {
      ok: false,
      code: "invalid_offset",
    });
    assert.deepEqual(popTaskDay(REPLICA, { direction: "after", days: 1.5, counting: "business" }, EMPTY, NOWHERE), {
      ok: false,
      code: "invalid_offset",
    });
  });
});

describe("a day off at the lawsuit's place", () => {
  it("is a weekend, a national holiday or a closure there, never a partial day", () => {
    assert.deepEqual(courtDayOff("2026-12-05", EMPTY, NOWHERE), { off: true, label: null });
    assert.deepEqual(courtDayOff("2026-12-25", EMPTY, NOWHERE), { off: true, label: "Natal" });
    assert.deepEqual(courtDayOff("2026-12-08", CLOSED_IN_SAO_PAULO, SAO_PAULO), {
      off: true,
      label: "Nossa Senhora da Conceição",
    });
    assert.deepEqual(courtDayOff("2026-12-09", CLOSED_IN_SAO_PAULO, SAO_PAULO), { off: false, label: null });
    assert.deepEqual(courtDayOff("2026-12-04", EMPTY, NOWHERE), { off: false, label: null });
    assert.deepEqual(courtDayOff("not a day", EMPTY, NOWHERE), { off: true, label: null });
  });
});

describe("the steps a POP may hold", () => {
  const step = (change: Partial<PopStep> = {}): PopStep => ({
    title: "Conferir os documentos",
    offset: "D+2u",
    who: "responsible",
    checklist: [],
    ...change,
  });

  it("takes a list of up to thirty steps, each with its title, its day and whose it is", () => {
    assert.equal(TASK_RULE_VERSION, "tarefa-v1");
    assert.equal(popStepsProblem([step()], "case_opened"), null);
    assert.equal(
      popStepsProblem(
        Array.from({ length: TASK_LIMITS.popSteps }, () => step()),
        "manual",
      ),
      null,
    );
    assert.deepEqual(popStepsProblem([], "manual"), { step: 0, code: "steps_count" });
    assert.deepEqual(
      popStepsProblem(
        Array.from({ length: 31 }, () => step()),
        "manual",
      ),
      { step: 0, code: "steps_count" },
    );
  });

  it("refuses a title out of its limits, an offset not written as the database keeps it and an unknown who", () => {
    assert.deepEqual(popStepsProblem([step(), step({ title: "x" })], "manual"), { step: 2, code: "title" });
    assert.deepEqual(popStepsProblem([step({ title: "a".repeat(161) })], "manual"), { step: 1, code: "title" });
    assert.deepEqual(popStepsProblem([step({ title: "Linha\u0007" })], "manual"), { step: 1, code: "title" });
    assert.deepEqual(popStepsProblem([step({ offset: "d+2u" })], "manual"), { step: 1, code: "offset" });
    assert.deepEqual(popStepsProblem([step({ offset: "D+400" })], "manual"), { step: 1, code: "offset" });
    assert.deepEqual(popStepsProblem([step({ who: "chefe" as PopStep["who"] })], "manual"), { step: 1, code: "who" });
  });

  it("asks the function, the person, OneJur's work and the message where the step names them", () => {
    assert.deepEqual(popStepsProblem([step({ who: "function" })], "manual"), { step: 1, code: "function" });
    assert.equal(popStepsProblem([step({ who: "function", function: "controladoria" })], "manual"), null);
    assert.deepEqual(popStepsProblem([step({ who: "person", user: "ana" })], "manual"), { step: 1, code: "person" });
    assert.deepEqual(popStepsProblem([step({ who: "one" })], "deadline"), { step: 1, code: "one_work" });
    assert.equal(popStepsProblem([step({ who: "one", one_work: "piece" })], "deadline"), null);
    // OneJur writes a piece only for a deadline, and tells a client only where there is a case.
    assert.deepEqual(popStepsProblem([step({ who: "one", one_work: "piece" })], "case_opened"), {
      step: 1,
      code: "one_work",
    });
    assert.deepEqual(popStepsProblem([step({ who: "one", one_work: "notify_client", message: "Oi" })], "admission"), {
      step: 1,
      code: "one_work",
    });
    assert.deepEqual(popStepsProblem([step({ who: "one", one_work: "notify_client" })], "case_opened"), {
      step: 1,
      code: "message",
    });
    assert.equal(
      popStepsProblem(
        [step({ who: "one", one_work: "notify_client", message: "Recebemos os seus documentos." })],
        "case_opened",
      ),
      null,
    );
  });

  it("holds a checklist to its limits and a wait to a step before it", () => {
    assert.deepEqual(popStepsProblem([step({ checklist: [" "] })], "manual"), { step: 1, code: "checklist" });
    assert.deepEqual(popStepsProblem([step({ checklist: Array.from({ length: 21 }, () => "Item") })], "manual"), {
      step: 1,
      code: "checklist",
    });
    assert.equal(popStepsProblem([step(), step({ after: 1 })], "manual"), null);
    assert.deepEqual(popStepsProblem([step(), step({ after: 2 })], "manual"), { step: 2, code: "after" });
  });

  it("counts a step back from an end only where the event has one ahead", () => {
    assert.deepEqual(
      ["deadline", "case_opened", "admission", "exit", "manual"].map((trigger) =>
        popCountsBefore(trigger as Parameters<typeof popCountsBefore>[0]),
      ),
      [true, false, true, true, false],
    );
    assert.equal(popStepsProblem([step({ offset: "D-2u" })], "deadline"), null);
    assert.equal(popStepsProblem([step({ offset: "D-10" })], "admission"), null);
    assert.deepEqual(popStepsProblem([step(), step({ offset: "D-1" })], "case_opened"), { step: 2, code: "before" });
    assert.deepEqual(popStepsProblem([step({ offset: "D-0" })], "manual"), { step: 1, code: "before" });
  });

  it("counts every step's day for one event", () => {
    assert.deepEqual(popDays([{ offset: "D+1u" }, { offset: "D-2u" }, { offset: "x" }], REPLICA, EMPTY, NOWHERE), [
      { day: "2026-12-04", moved: false, afterEnd: false },
      { day: "2026-12-11", moved: false, afterEnd: false },
      null,
    ]);
  });
});

describe("a POP read from the firm's written procedure", () => {
  it("keeps what passes a POP's checks and says what to check", () => {
    const read = popReadingOf({
      e_procedimento: true,
      nome: "  Contestação no juizado ",
      gatilho: "prazo",
      passos: [
        {
          titulo: "Ler a inicial",
          dias: 1,
          antes: false,
          uteis: true,
          quem: "advogado_do_caso",
          funcao: "",
          checklist: ["Pedidos", " "],
        },
        {
          titulo: "Protocolar — conferir o recibo",
          dias: 2,
          antes: true,
          uteis: true,
          quem: "funcao",
          funcao: "controladoria",
          checklist: [],
        },
        { titulo: "x", dias: 0, antes: false, uteis: false, quem: "responsavel", funcao: "", checklist: [] },
        {
          titulo: "Revisar",
          dias: 900,
          antes: false,
          uteis: false,
          quem: "funcao",
          funcao: "estagiario",
          checklist: [],
        },
      ],
      observacoes: "Confira quem protocola!",
    });
    assert.equal(read.isProcedure, true);
    assert.equal(read.name, "Contestação no juizado");
    assert.equal(read.trigger, "deadline");
    assert.deepEqual(
      read.steps.map((s) => [s.title, s.offset, s.who, s.function, s.checklist]),
      [
        ["Ler a inicial", "D+1u", "case_lawyer", null, ["Pedidos"]],
        ["Protocolar, conferir o recibo", "D-2u", "function", "controladoria", []],
        ["Revisar", "D+365", "responsible", null, []],
      ],
    );
    assert.equal(read.note, "Confira quem protocola.");
    assert.equal(popStepsProblem(read.steps, read.trigger), null);
  });

  it("gives a team's POP steps of who applies it, and a document with no steps is no procedure", () => {
    const team = popReadingOf({
      e_procedimento: true,
      nome: "Entrada na equipe",
      gatilho: "admissao",
      passos: [
        {
          titulo: "Criar o e-mail",
          dias: 0,
          antes: false,
          uteis: false,
          quem: "responsavel",
          funcao: "",
          checklist: [],
        },
      ],
      observacoes: "",
    });
    assert.equal(team.trigger, "admission");
    assert.equal(team.steps[0]?.who, "applier");
    assert.equal(popReadingOf({ e_procedimento: true, nome: "Nada", gatilho: "x", passos: [] }).isProcedure, false);
    assert.equal(popReadingOf(null).trigger, "manual");
  });
});

describe("a task proposed from a conversation", () => {
  it("keeps a title, notes, a day from today on and a short checklist", () => {
    assert.deepEqual(
      taskProposalOf(
        {
          titulo: "Ligar para a cliente — confirmar o endereço!",
          notas: "Ela pediu retorno.",
          dia: "2026-12-18",
          checklist: ["Endereço", ""],
        },
        "2026-12-15",
      ),
      {
        title: "Ligar para a cliente, confirmar o endereço.",
        notes: "Ela pediu retorno.",
        dueOn: "2026-12-18",
        checklist: ["Endereço"],
      },
    );
  });

  it("leaves out a day in the past or beyond a year, and gives nothing with no title", () => {
    assert.equal(
      taskProposalOf({ titulo: "Retornar", notas: "", dia: "2026-12-01", checklist: [] }, "2026-12-15")?.dueOn,
      "",
    );
    assert.equal(
      taskProposalOf({ titulo: "Retornar", notas: "", dia: "2028-12-01", checklist: [] }, "2026-12-15")?.dueOn,
      "",
    );
    assert.equal(taskProposalOf({ titulo: " ", notas: "x" }, "2026-12-15"), null);
  });
});
