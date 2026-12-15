// Who writes about a vacancy in the conversation (parity TR-072): the vacancy named, or the only one open, makes the
// person its candidate and asks the résumé; several open and none named, OneJur asks which; a conversation that
// already applied calls a person only when it writes words, never for a file alone.
import { describe, expect, it } from "vitest";
import { candidateTurn, vacancyTurn, type TurnResult } from "./turn.ts";

const base: Omit<TurnResult, "path"> = { seen_until: null, reply: null, reply_mode: "send", call_team: null };
const two = [
  { id: "v-a", titulo: "Advogado trabalhista" },
  { id: "v-b", titulo: "Estagiário de direito" },
];

describe("vacancyTurn", () => {
  it("makes the person a candidate of the vacancy the reading named", () => {
    const result = vacancyTurn({ vacancies: two, candidate: null, messages: [] }, base, "v2");
    expect(result.path).toBe("vacancy");
    expect(result.candidate?.vacancy_id).toBe("v-b");
    expect(result.reply).toContain("Estagiário de direito");
    expect(result.reply).toContain("currículo");
  });

  it("takes the only vacancy open when none was named", () => {
    const result = vacancyTurn({ vacancies: [two[0]!], candidate: null, messages: [] }, base, "");
    expect(result.candidate?.vacancy_id).toBe("v-a");
  });

  it("asks which, by their titles, when several are open and none was named", () => {
    const result = vacancyTurn({ vacancies: two, candidate: null, messages: [] }, base, "");
    expect(result.candidate).toBeUndefined();
    expect(result.path).toBe("new");
    expect(result.reply).toContain("Advogado trabalhista, Estagiário de direito");
  });

  it("never takes a key that names no open vacancy", () => {
    const result = vacancyTurn({ vacancies: two, candidate: null, messages: [] }, base, "v9");
    expect(result.candidate).toBeUndefined();
  });
});

describe("candidateTurn", () => {
  const candidate = { id: "c1", vaga: "Advogado trabalhista" };
  it("leaves a file alone to the card", () => {
    const result = candidateTurn({ candidate, messages: [{ de: "pessoa", texto: "[document]" }] }, base);
    expect(result.path).toBe("vacancy");
    expect(result.reply).toBeNull();
    expect(result.call_team).toBeNull();
  });

  it("calls a person when the candidate writes words", () => {
    const result = candidateTurn({ candidate, messages: [{ de: "pessoa", texto: "Qual é o horário?" }] }, base);
    expect(result.reply).toBeNull();
    expect(result.call_team).toContain("Advogado trabalhista");
  });
});
