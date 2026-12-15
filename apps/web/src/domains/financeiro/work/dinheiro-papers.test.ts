// The words of the papers a client gets (FI-033, FI-063): the value in words as a check writes it, what each paper says,
// and that neither names the platform.
import { describe, expect, it } from "vitest";
import { aboutText, moneyInWords, numberInWords, receiptPaper, statementPaper } from "./dinheiro-papers.ts";

const text = (blocks: readonly { kind: string; text?: string; name?: string; detail?: string }[]) =>
  blocks.map((b) => [b.text, b.name, b.detail].filter(Boolean).join(" ")).join("\n");

describe("the value in words", () => {
  it("writes numbers as a check does", () => {
    expect(numberInWords(1500)).toBe("mil e quinhentos");
    expect(numberInWords(1250)).toBe("mil duzentos e cinquenta");
    expect(numberInWords(1_500_000)).toBe("um milhão e quinhentos mil");
    expect(numberInWords(100)).toBe("cem");
  });

  it("writes reais and centavos", () => {
    expect(moneyInWords(150)).toBe("um real e cinquenta centavos");
    expect(moneyInWords(100_000_000)).toBe("um milhão de reais");
    expect(moneyInWords(123_456)).toBe("mil duzentos e trinta e quatro reais e cinquenta e seis centavos");
  });

  it("names what a payment was for by the code the books wrote", () => {
    expect(aboutText("@fees:entrada")).toBe("entrada dos honorários");
    expect(aboutText("@act:hearing")).toBe("honorários por audiência realizada");
    expect(aboutText("@success")).toBe("honorários de êxito");
    expect(aboutText("Consulta de 10/12.")).toBe("Consulta de 10/12");
  });
});

describe("the papers", () => {
  const receipt = receiptPaper({
    firm: "Escritório Exemplo",
    firmDocument: "11222333000181",
    payer: "Maria da Silva Exemplo",
    payerCpf: "12345678909",
    cents: 150_000,
    paidOn: "2026-12-10",
    about: "@fees:entrada",
    caseNumber: 7,
    issuedOn: "2026-12-15",
  });

  it("the receipt says who received, from whom, how much in words and what for", () => {
    const words = text(receipt.blocks);
    expect(receipt.title).toBe("Recibo do caso nº 7");
    expect(words).toContain("Escritório Exemplo, CNPJ nº 11.222.333/0001-81 recebeu de Maria da Silva Exemplo");
    expect(words).toContain("CPF nº 123.456.789-09");
    expect(words).toContain("(mil e quinhentos reais)");
    expect(words).toContain("referente a entrada dos honorários, do caso nº 7");
    expect(words).toContain("Emitido em 15 de dezembro de 2026.");
  });

  it("the statement of account says the part, what was kept and why, and what was passed on", () => {
    const statement = statementPaper({
      firm: "Escritório Exemplo",
      firmDocument: null,
      person: "Maria da Silva Exemplo",
      personCpf: null,
      minor: false,
      caseNumber: 7,
      cnj: "00000018820998090001",
      court: "TJGO",
      path: "firm",
      releasedCents: 1_000_000,
      releasedOn: "2026-12-01",
      grossCents: 1_000_000,
      feesCents: 300_000,
      feesPercent: 30,
      costsCents: 0,
      held: [{ reason: "cap_art50", cents: 10_000 }],
      payableCents: 690_000,
      paidOn: "2026-12-08",
      account: { kind: "pix", ends: "8909" },
      issuedOn: "2026-12-15",
    });
    const words = text(statement.blocks);
    expect(words).toContain("Processo: 0000001-88.2099.8.09.0001 (TJGO)");
    expect(words).toContain("(30% conforme o contrato de honorários)");
    expect(words).toContain("valor acima do limite dos honorários");
    expect(words).toContain("Repassado a você: R$ 6.900,00 em 08/12/2026");
    expect(words).toContain("Pix na chave do seu CPF, final 8909");
    expect(words).toContain("nunca pede pagamento para liberar um valor");
  });

  it("never names the platform", () => {
    expect(text(receipt.blocks)).not.toMatch(/onejur/iu);
  });
});
