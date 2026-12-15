// The weekly summary, the pure half (parity TR-080): the Monday morning it goes and the week it tells, the facts read,
// an empty week, and the week said in its words, only numbers.
import { describe, expect, it } from "vitest";
import { say } from "./words.ts";
import { digestEmpty, digestText, readWeekFacts, weekLabel, weeklyPhase } from "./resumo.ts";

const raw = {
  week: "2026-12-07",
  week_end: "2026-12-13",
  tests_counted: false,
  cases: {
    opened: 5,
    opened_before: 3,
    closings: 2,
    closings_before: 1,
    filed: 1,
    filed_before: 0,
    ended: 0,
    ended_before: 2,
    going: 40,
  },
  outcomes: { won: 2, partial: 1, lost: 0, settlements: 1, final: 0, received: 1, received_cents: 1234567 },
  ahead: { deadlines: 3, hearings: 1 },
  waiting: { attention: 4, overdue: 0, approvals: 2 },
  onejur: { month: "2026-12-01", acts: 120, minutes: 830 },
};

describe("the weekly summary", () => {
  it("goes on a Monday morning of Brasília, from seven to noon, and tells the week before", () => {
    expect(weeklyPhase(new Date("2026-12-14T09:59:00Z"))).toEqual({ week: "2026-12-07", phase: "before" });
    expect(weeklyPhase(new Date("2026-12-14T10:00:00Z"))).toEqual({ week: "2026-12-07", phase: "window" });
    expect(weeklyPhase(new Date("2026-12-14T15:00:00Z"))).toEqual({ week: "2026-12-07", phase: "after" });
    expect(weeklyPhase(new Date("2026-12-15T10:00:00Z")).phase).toBe("off");
    // Sunday night in Brasília is still Sunday, though Monday already in UTC.
    expect(weeklyPhase(new Date("2026-12-14T02:00:00Z")).phase).toBe("off");
  });

  it("reads the facts, and nothing from an answer that is not one", () => {
    expect(readWeekFacts(null)).toBeNull();
    expect(readWeekFacts({ week: "ontem" })).toBeNull();
    const facts = readWeekFacts(raw)!;
    expect([facts.cases.opened, facts.outcomes.receivedCents, facts.onejur.acts]).toEqual([5, 1234567, 120]);
  });

  it("sends nothing for an empty week, even with something waiting", () => {
    const empty = readWeekFacts({
      ...raw,
      cases: { going: 10 },
      outcomes: {},
      ahead: {},
      waiting: { attention: 3 },
      onejur: { acts: 30 },
    })!;
    expect(digestEmpty(empty)).toBe(true);
    expect(digestEmpty(readWeekFacts(raw)!)).toBe(false);
    expect(digestEmpty(readWeekFacts({ ...raw, cases: {}, outcomes: {}, ahead: { hearings: 1 } })!)).toBe(false);
  });

  it("says the week in numbers only, the money of the alvarás in reais, and the test cases when they count", () => {
    const text = digestText(readWeekFacts(raw)!, "Escritório Teste", say);
    expect(text.subject).toBe("O resumo da semana de 7 a 13 de dezembro");
    expect(text.paragraphs[0]).toBe(
      "Casos abertos: 5 (na semana anterior, 3). Fechados: 2 (1). Protocolados: 1 (0). Encerrados: 0 (2).",
    );
    expect(text.paragraphs).toContain("Alvarás recebidos: 1, R$ 12.345,67 no total.");
    expect(text.paragraphs.some((line) => line.includes("dezembro: 120, cerca de 14 h"))).toBe(true);
    expect(text.notes).toHaveLength(1);
    const tests = digestText(readWeekFacts({ ...raw, tests_counted: true })!, "Escritório Teste", say);
    expect(tests.notes).toHaveLength(2);
    expect(weekLabel("2026-11-30", "2026-12-06")).toBe("30 de novembro a 6 de dezembro");
  });
});
