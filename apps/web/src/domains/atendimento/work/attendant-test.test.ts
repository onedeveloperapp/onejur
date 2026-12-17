// What the attendant would do besides answering, as the test phone says it (parity AT-038).
import { describe, expect, it } from "vitest";
import { testOutcome } from "./attendant-test.ts";
import type { TurnResult } from "./turn.ts";

const base: TurnResult = { seen_until: null, path: "case", reply: "Oi", reply_mode: "send", call_team: null };
const target = {
  areas: [{ id: "a1", nome: "Consumidor", cobre: null, modulo: null, script: null }],
  referable: [
    {
      law_area: "previdenciario",
      nome: "Previdenciário",
      cobre: "INSS",
      colegas: [
        {
          id: "g1",
          name: "Renata Exemplo",
          oab_uf: "GO",
          oab_number: "12345",
          city: "Goiânia",
          phone: null,
          email: null,
        },
      ],
    },
  ],
};

describe("the test phone's outcome", () => {
  it("says the case it would open, by its area", () => {
    expect(testOutcome({ ...base, open_case: { area_id: "a1", summary: null } }, target)).toEqual({
      acts: "open_case",
      area: "Consumidor",
    });
  });

  it("says the colleague it would refer to", () => {
    const refer = { colleague_id: "g1", law_area: "previdenciario", chosen_by: "first" as const, fallback: "x" };
    expect(testOutcome({ ...base, path: "referred", refer }, target)).toEqual({
      acts: "refer",
      colleague: "Renata Exemplo",
      area: "Previdenciário",
    });
  });

  it("says why it would call a person, and that the rules on advertising held an answer", () => {
    expect(testOutcome({ ...base, path: "team", call_team: "Assunto fora das áreas." }, target)).toEqual({
      acts: "call_team",
      why: "Assunto fora das áreas.",
    });
    expect(testOutcome({ ...base, reply_mode: "draft", draft_why: "publicity" }, target)).toEqual({
      acts: "answer",
      held: true,
    });
  });

  it("says when the firm has a person check OneJur's answers before they go", () => {
    expect(testOutcome({ ...base, reply_mode: "draft", draft_why: "approval" }, target)).toEqual({
      acts: "answer",
      approval: true,
    });
  });
});
