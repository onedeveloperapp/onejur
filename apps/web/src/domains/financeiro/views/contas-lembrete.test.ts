import { describe, expect, it } from "vitest";
import { billWords, howToPay, reminderBody, type ReminderFacts } from "./contas-lembrete.ts";

const facts = (over: Partial<ReminderFacts> = {}): ReminderFacts => ({
  firm: "Souza Advogados",
  firstName: "Maria",
  description: "Parcela dos honorários contratuais",
  seriesIndex: 2,
  seriesTotal: 6,
  restCents: 85000,
  dueOn: "2099-12-10",
  billLink: null,
  pay: { pix_kind: "cnpj", pix_key: "12345678000190", beneficiary: "Souza Advogados", link: null },
  ...over,
});

describe("the reminder of payment", () => {
  it("names the bill with its installment, the value, the day and the firm's own Pix, in the firm's name", () => {
    const body = reminderBody(facts());
    expect(body).toContain("Olá, Maria.");
    expect(body).toContain(
      "O escritório Souza Advogados lembra do pagamento de parcela dos honorários contratuais (parcela 2 de 6)",
    );
    expect(body).toContain("R$ 850,00");
    expect(body).toContain("10/12/2099");
    expect(body).toContain("Pix 12.345.678/0001-90, em nome de Souza Advogados");
    expect(body).toContain("responda SAIR");
    expect(body).not.toMatch(/[—–!]/u);
  });

  it("reads a firm whose name starts with Escritório once (FI-A08)", () => {
    expect(reminderBody(facts({ firm: "Escritório Prado" }))).toContain("O Escritório Prado lembra");
  });

  it("writes the bill's own link first, else the Pix and the firm's link", () => {
    expect(howToPay(facts({ billLink: "https://banco.exemplo/boleto/1" }))).toBe(
      "o link https://banco.exemplo/boleto/1",
    );
    expect(
      howToPay(
        facts({
          pay: { pix_kind: "email", pix_key: "pix@exemplo.test", beneficiary: null, link: "https://pague.exemplo" },
        }),
      ),
    ).toBe("Pix pix@exemplo.test, ou o link https://pague.exemplo");
  });

  it("writes nothing when the firm gave no way to pay", () => {
    expect(reminderBody(facts({ pay: { pix_kind: null, pix_key: null, beneficiary: null, link: null } }))).toBeNull();
  });

  it("says a bill with no words of its own in general words, and with no name, greets plainly", () => {
    expect(billWords({ description: null, seriesIndex: null, seriesTotal: null })).toBe("uma conta com o escritório");
    expect(reminderBody(facts({ firstName: null }))?.startsWith("Olá. ")).toBe(true);
  });
});
