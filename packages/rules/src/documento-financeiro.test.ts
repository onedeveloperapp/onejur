import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { cobrancaBarcode, cobrancaLine, factorOf } from "./boleto.ts";
import { financeDocumentBriefing, financeDocumentContextOf, financeDocumentReadingOf } from "./documento-financeiro.ts";

// Every company, value and line here is invented.
const categories = [
  { id: "cat-power", name: "Energia, água e internet" },
  { id: "cat-rent", name: "Aluguel e condomínio" },
];
const today = "2099-11-10";

function line(due: string, cents: number): string {
  const head = `3419${String(factorOf(due)).padStart(4, "0")}${String(cents).padStart(10, "0")}`;
  return cobrancaLine(cobrancaBarcode(head + "1090000000017654321000".padEnd(25, "0")));
}

const answer = (changes: Record<string, unknown> = {}) => ({
  tipo: "conta_consumo",
  legivel: true,
  favorecido: "Energia Teste S.A.",
  pagador: "Lima Advocacia",
  valor_centavos: 18990,
  vencimento: "2099-11-20",
  competencia: "2099-10",
  data_pagamento: "",
  linha_digitavel: "",
  descricao: "Energia elétrica do escritório, outubro",
  categoria: 1,
  observacoes: "",
  ...changes,
});

describe("a document of the books read by OneJur", () => {
  it("fills what it says, the category by its number in the chart it was given", () => {
    const read = financeDocumentReadingOf(answer(), { categories }, today);
    assert.equal(read.kind, "conta_consumo");
    assert.equal(read.counterparty, "Energia Teste S.A.");
    assert.equal(read.cents, 18990);
    assert.equal(read.dueOn, "2099-11-20");
    assert.equal(read.competence, "2099-10");
    assert.equal(read.categoryId, "cat-power");
    assert.equal(read.typedLine, null);
    assert.equal(read.lineFailed, false);
    assert.deepEqual(read.dropped, []);
  });

  it("gives a typed line that checks the last word on the value and the due day", () => {
    const read = financeDocumentReadingOf(
      answer({ linha_digitavel: line("2026-11-25", 19990), valor_centavos: 18990, vencimento: "2026-11-20" }),
      { categories },
      "2026-11-10",
    );
    assert.equal(read.dueOn, "2026-11-25");
    assert.equal(read.typedLine?.length, 47);
    assert.equal(read.barcode?.length, 44);
    assert.equal(read.cents, 19990);
    assert.equal(read.valueFromLine, true);
  });

  it("keeps no line that does not check, and says so", () => {
    const good = line("2026-11-25", 19990);
    const wrong = good.slice(0, 2) + ((Number(good[2]) + 1) % 10) + good.slice(3);
    const read = financeDocumentReadingOf(answer({ linha_digitavel: wrong }), { categories }, today);
    assert.equal(read.typedLine, null);
    assert.equal(read.lineFailed, true);
    assert.equal(read.cents, 18990);
  });

  it("leaves out a value, a day or a month that is not one, and a category it was not given", () => {
    const read = financeDocumentReadingOf(
      answer({
        valor_centavos: -5,
        vencimento: "2099-02-30",
        competencia: "2099-13",
        data_pagamento: "ontem",
        categoria: 9,
      }),
      { categories },
      today,
    );
    assert.equal(read.cents, null);
    assert.equal(read.dueOn, null);
    assert.equal(read.competence, null);
    assert.equal(read.paidOn, null);
    assert.equal(read.categoryId, null);
    assert.deepEqual(read.dropped, ["cents", "dueOn", "competence", "paidOn"]);
  });

  it("reads a kind it does not know as another, and a day far from today as none", () => {
    const read = financeDocumentReadingOf(answer({ tipo: "fatura", vencimento: "2049-01-10" }), { categories }, today);
    assert.equal(read.kind, "outro");
    assert.equal(read.dueOn, null);
  });

  it("tells the model the way of the money and the chart by numbers, never the categories' ids", () => {
    const briefing = financeDocumentBriefing({ direction: "pay", target: "bill", categories });
    assert.match(briefing, /conta a pagar/u);
    assert.match(briefing, /1\. Energia, água e internet/u);
    assert.doesNotMatch(briefing, /cat-power/u);
    assert.deepEqual(financeDocumentContextOf({ direction: "receive", target: "bill", categories: [{ id: 1 }] }), {
      direction: "receive",
      target: "bill",
      categories: [],
    });
  });
});
