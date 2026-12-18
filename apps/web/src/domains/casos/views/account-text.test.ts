import { describe, expect, it } from "vitest";
import { accountDays, moneyParts, tidyAccount } from "./account-text.ts";

describe("the order of the facts by its days", () => {
  it("groups the facts of a day, keeps its moment and leaves a line with no day under the day before", () => {
    const days = accountDays([
      "25/08/2099: primeira reunião remota com o vendedor.",
      "25/08/2099, 18:30: o vendedor mandou os links de pagamento.",
      "26/08/2099: pagou R$ 6.000,00 no cartão.",
      "Com um mês de contrato, nenhum aluno pagante.",
      "",
    ]);
    expect(days).toEqual([
      {
        day: "25/08/2099",
        events: [
          { time: null, text: "Primeira reunião remota com o vendedor." },
          { time: "18:30", text: "O vendedor mandou os links de pagamento." },
        ],
      },
      {
        day: "26/08/2099",
        events: [
          { time: null, text: "Pagou R$ 6.000,00 no cartão." },
          { time: null, text: "Com um mês de contrato, nenhum aluno pagante." },
        ],
      },
    ]);
  });

  it("opens a group with no day for what comes before any day, and a new group when a day comes back", () => {
    const days = accountDays([
      "Antes de tudo, a indicação.",
      "01/09/2099: um fato.",
      "02/09/2099: outro.",
      "01/09/2099: de volta.",
    ]);
    expect(days.map((d) => d.day)).toEqual([null, "01/09/2099", "02/09/2099", "01/09/2099"]);
    expect(days[0]?.events[0]?.text).toBe("Antes de tudo, a indicação.");
  });

  it("keeps whole a dated line it cannot split", () => {
    expect(accountDays(["03/09/2099 a empresa não respondeu"])[0]).toEqual({
      day: "03/09/2099",
      events: [{ time: null, text: "A empresa não respondeu" }],
    });
  });
});

describe("the money in a fact", () => {
  it("sets each amount apart", () => {
    expect(moneyParts("pagou R$ 4.000,00 e R$2.000,00 no pix")).toEqual([
      { text: "pagou ", money: false },
      { text: "R$ 4.000,00", money: true },
      { text: " e ", money: false },
      { text: "R$2.000,00", money: true },
      { text: " no pix", money: false },
    ]);
    expect(moneyParts("sem valor")).toEqual([{ text: "sem valor", money: false }]);
  });
});

describe("a written account", () => {
  it("closes the runs of empty lines a pasted picture left, and keeps the words", () => {
    expect(tidyAccount("Primeiro.\r\nconforme print abaixo:\n\n\n   \n\n\nNo dia 26 \n\nFim.\n\n")).toBe(
      "Primeiro.\nconforme print abaixo:\n\nNo dia 26\n\nFim.",
    );
  });
});
