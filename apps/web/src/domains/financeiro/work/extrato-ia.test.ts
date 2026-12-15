import { describe, expect, it } from "vitest";
import { categorizeAnswers, categorizeBriefing } from "./extrato-ia.ts";

const target = {
  categories: [
    { id: "c-income", kind: "income", name: "Honorários contratuais" },
    { id: "c-fees", kind: "expense", name: "Tarifas bancárias e juros" },
  ],
  lines: [
    { id: "l-1", posted_on: "2026-11-01", cents: -3590, memo: "TARIFA PACOTE" },
    { id: "l-2", posted_on: "2026-11-02", cents: "50000", memo: "PIX RECEBIDO 123.456.789-09 MARIA" },
    { id: "l-3", posted_on: "2026-11-03", cents: 100, memo: "" },
  ],
};

describe("what the AI is handed of a statement's lines (FI-019)", () => {
  it("numbers the chart and the lines, each value in reais with its sign, the memo masked", () => {
    const briefing = categorizeBriefing(target);
    expect(briefing).toContain("1. receita: Honorários contratuais");
    expect(briefing).toContain("2. despesa: Tarifas bancárias e juros");
    expect(briefing).toContain("1. 2026-11-01 · -R$ 35,90 · TARIFA PACOTE");
    expect(briefing).toContain("2. 2026-11-02 · R$ 500,00 · PIX RECEBIDO [CPF] MARIA");
    expect(briefing).toContain("3. 2026-11-03 · R$ 1,00 · (sem histórico)");
    expect(briefing).not.toContain("123.456.789-09");
  });

  it("reads the answer back to the lines and categories by their numbers, sure only with a category", () => {
    expect(
      categorizeAnswers(target, {
        linhas: [
          { n: 1, categoria: 2, quem: "Banco  Teste", certeza: "alta" },
          { n: 2, categoria: 0, quem: "", certeza: "alta" },
          { n: 2, categoria: 1, quem: "", certeza: "alta" },
          { n: 9, categoria: 1, quem: "", certeza: "alta" },
          { n: 3, categoria: 7, quem: "", certeza: "baixa" },
        ],
      }),
    ).toEqual([
      { line: "l-1", category: "c-fees", who: "Banco Teste", sure: true },
      { line: "l-2", category: null, who: "", sure: false },
      { line: "l-3", category: null, who: "", sure: false },
    ]);
    expect(categorizeAnswers(target, null)).toEqual([]);
  });
});
