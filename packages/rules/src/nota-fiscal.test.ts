import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { INVOICE_TASK, invoiceMatches, invoiceReadingOf } from "./nota-fiscal.ts";

const today = "2026-11-10";

describe("the invoice the firm issued, read by OneJur", () => {
  it("reads it by its task", () => {
    assert.equal(INVOICE_TASK, "financeiro.nota.leitura");
  });

  it("keeps its number as printed, its day, its value, its taker and its code", () => {
    assert.deepEqual(
      invoiceReadingOf(
        {
          e_nota_de_servico: true,
          numero: " 2026. 000123 ",
          data_emissao: "2026-11-05",
          valor_centavos: 150_000,
          tomador: "Maria Teste",
          codigo_verificacao: "AB12-CD34",
          observacoes: "",
        },
        today,
      ),
      {
        isInvoice: true,
        number: "2026000123",
        issuedOn: "2026-11-05",
        cents: 150_000,
        taker: "Maria Teste",
        code: "AB12-CD34",
        note: "",
      },
    );
  });

  it("leaves out a day still to come and a value that is none, and says whether the value is the fee's", () => {
    const read = invoiceReadingOf({ e_nota_de_servico: true, numero: "77", data_emissao: "2026-12-01" }, today);
    assert.equal(read.issuedOn, "");
    assert.equal(read.cents, 0);
    assert.equal(invoiceMatches(read, 150_000), null);
    assert.equal(invoiceMatches({ cents: 120_000 }, 150_000), false);
    assert.equal(invoiceMatches({ cents: 150_000 }, 150_000), true);
  });

  it("says what is not an invoice, and writes its note with no dash nor exclamation mark", () => {
    const read = invoiceReadingOf({ e_nota_de_servico: false, observacoes: "Isto é um recibo — confira!" }, today);
    assert.equal(read.isInvoice, false);
    assert.equal(read.note, "Isto é um recibo, confira.");
    assert.deepEqual(invoiceReadingOf(null, today).number, "");
  });
});
