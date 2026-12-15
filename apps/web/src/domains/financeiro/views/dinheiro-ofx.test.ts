// The test court's statement (FI-087): the alvarás coming in, the clients' parts going out and the bills open, each a
// line of its own id, in an OFX the books read.
import { describe, expect, it } from "vitest";
import { testStatementLines, testStatementOfx } from "./dinheiro-ofx.ts";

const DATA = {
  firm: "Escritório de Teste",
  releases: [{ id: "f1", cents: 1_000_000, on: "2026-12-10", cnj: "00000018820998090001" }],
  transfers: [{ id: "s1", cents: 700_000, on: null, name: "Maria da Silva Exemplo" }],
  bills: [{ id: "b1", direction: "pay" as const, cents: 15_000, on: "2026-12-20", counterparty: "Aluguel" }],
};

describe("the test court's statement", () => {
  it("writes each money as a line of its own, the future ones on today", () => {
    expect(testStatementLines(DATA, "2026-12-15").map((l) => [l.id, l.on, l.cents])).toEqual([
      ["ALV-f1", "2026-12-10", 1_000_000],
      ["CTA-b1", "2026-12-15", -15_000],
      ["PIX-s1", "2026-12-15", -700_000],
    ]);
  });

  it("is an OFX with the words the books read as a client's money", () => {
    const ofx = testStatementOfx(DATA, "2026-12-15");
    expect(ofx).toContain("<FITID>ALV-f1<MEMO>ALVARA JUDICIAL 00000018820998090001");
    expect(ofx).toContain("<TRNAMT>-7000.00");
    expect(ofx).toContain("<MEMO>PIX ENVIADO MARIA DA SILVA EXEMPLO");
  });
});
