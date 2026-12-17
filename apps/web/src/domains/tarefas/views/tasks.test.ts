// The board's address, a task's day against today and the days a deadline's POP would give its steps (parity TR-027,
// TR-034): the view and the panel kept in the address, what is no view read as all, and each proposed step dated by
// the rule over the deadline's term, never before today.
import { describe, expect, it } from "vitest";
import { boardAddressOf, boardHref, dueState, offsetSaid, offsetWordsOf, proposedSteps } from "./tasks.ts";
import type { PopProposal } from "./types.ts";

const TASK = "4f1c2b8e-0c1d-4a7e-9f3b-2d5c6e7f8a9b";

describe("a step's day in words", () => {
  const words = offsetWordsOf({
    "panel.offset.same": "No dia do evento",
    "panel.offset.end": "No fim",
    "panel.offset.day": "1 dia",
    "panel.offset.days": "{count} dias",
    "panel.offset.business_day": "1 dia útil",
    "panel.offset.business_days": "{count} dias úteis",
    "panel.offset.after": "{span} depois do evento",
    "panel.offset.before": "{span} antes do fim",
  });

  it("says the days, their kind and their side, never the code", () => {
    expect(offsetSaid("D+2u", words)).toBe("2 dias úteis depois do evento");
    expect(offsetSaid("D-1", words)).toBe("1 dia antes do fim");
    expect(offsetSaid("D+1u", words)).toBe("1 dia útil depois do evento");
    expect(offsetSaid("D-10", words)).toBe("10 dias antes do fim");
    expect(offsetSaid("D+0", words)).toBe("No dia do evento");
    expect(offsetSaid("D-0u", words)).toBe("No fim");
  });

  it("says nothing of a code it cannot read", () => {
    expect(offsetSaid(null, words)).toBe("");
    expect(offsetSaid("D*2", words)).toBe("");
  });
});

describe("the board's address", () => {
  it("reads the view, the person, the load, the done ones and the open task", () => {
    expect(boardAddressOf({ ver: "late", pessoa: "ninguem", feitas: "50", tarefa: TASK })).toEqual({
      view: "late",
      person: "ninguem",
      load: false,
      done: 50,
      task: TASK,
    });
    expect(boardAddressOf({ ver: "qualquer", pessoa: "alguem", feitas: "-1", tarefa: "nada", como: "carga" })).toEqual({
      view: "all",
      person: null,
      load: true,
      done: null,
      task: null,
    });
  });

  it("writes it back with a change, leaving out what is the default", () => {
    const here = boardAddressOf({ ver: "mine" });
    expect(boardHref(here, { task: TASK })).toBe(`/tarefas?ver=mine&tarefa=${TASK}`);
    expect(boardHref(here, { view: "all" })).toBe("/tarefas");
    expect(boardHref(boardAddressOf({}), { done: 0 })).toBe("/tarefas?feitas=0");
  });
});

describe("a task's day", () => {
  it("is late past it, today on it, ahead before it, and nothing once done", () => {
    expect(dueState({ due_on: "2099-03-01", done_at: null }, "2099-03-02")).toBe("late");
    expect(dueState({ due_on: "2099-03-02", done_at: null }, "2099-03-02")).toBe("today");
    expect(dueState({ due_on: "2099-03-05", done_at: null }, "2099-03-02")).toBe("ahead");
    expect(dueState({ due_on: "2099-03-01", done_at: "2099-03-01T10:00:00Z" }, "2099-03-02")).toBeNull();
    expect(dueState({ due_on: null, done_at: null }, "2099-03-02")).toBeNull();
  });
});

describe("a deadline's proposal", () => {
  const proposal: PopProposal = {
    deadline_id: "d",
    case_id: "c",
    // A term from Thursday 2026-12-03 to Tuesday 2026-12-15, proposed on Monday 2026-12-07.
    starts_on: "2026-12-03",
    ends_on: "2026-12-15",
    today: "2026-12-07",
    pop: {
      id: "p",
      name: "Réplica",
      steps: [
        { title: "Ler a contestação", offset: "D+1u", who: "case_lawyer", checklist: [] },
        { title: "Revisar", offset: "D-2u", who: "responsible", checklist: [] },
        { title: "Escrever a peça", offset: "D-3u", who: "one", one_work: "piece", checklist: [] },
      ],
    },
    owners: [
      { owner: "u1", by_one: false, one_work: null, name: "Ana" },
      { owner: "u2", by_one: false, one_work: null, name: null },
      { owner: null, by_one: true, one_work: "piece", name: null },
    ],
    place: { proceedingKind: null, system: null, comarca: null },
    calendar: { years: [], days: [] },
  };

  it("dates each step by the rule, never before today, and says whose it would be", () => {
    expect(proposedSteps(proposal)).toEqual([
      { title: "Ler a contestação", day: "2026-12-07", owner: "Ana", byOne: false, oneWork: null, moved: true },
      { title: "Revisar", day: "2026-12-11", owner: null, byOne: false, oneWork: null, moved: false },
      { title: "Escrever a peça", day: "2026-12-10", owner: null, byOne: true, oneWork: "piece", moved: false },
    ]);
  });
});
