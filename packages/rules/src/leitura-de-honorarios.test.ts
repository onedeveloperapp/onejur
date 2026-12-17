import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { countsIn, excerptIn, moneyIn, percentsIn, readFeeTermsOutput } from "./leitura-de-honorarios.ts";

// An invented fee contract of a firm, as its library keeps it: what changes per client is a mark.
const CONTRACT = `CONTRATO DE PRESTAÇÃO DE SERVIÇOS ADVOCATÍCIOS

CONTRATANTE: [[NOME]], inscrito no CPF sob o nº [[CPF]].

Cláusula 3ª. Pelos serviços, o CONTRATANTE pagará ao escritório a quantia de R$ 1.500,00 (mil e quinhentos reais) na assinatura deste contrato, e mais 3 (três) parcelas mensais de R$ 500,00 cada uma.

Cláusula 4ª. Em caso de êxito, o escritório receberá 30% (trinta por cento) do proveito econômico obtido, nunca menos que R$ 800,00. Havendo acordo, o percentual será de 25% (vinte e cinco por cento).

Cláusula 5ª. Por audiência realizada será devido o valor de R$ 300,00, e por recurso interposto em favor do CONTRATANTE, R$ 450,00.

Cláusula 6ª. O atraso no pagamento sujeitará o CONTRATANTE à multa de 2% e juros de 1% ao mês.`;

const ANSWER = {
  e_contrato_de_honorarios: true,
  entrada_centavos: 150000,
  entrada_trecho: "a quantia de R$ 1.500,00 (mil e quinhentos reais) na assinatura deste contrato",
  parcelas: 3,
  parcela_centavos: 50000,
  parcelas_trecho: "e mais 3 (três) parcelas mensais de R$ 500,00 cada uma",
  mensalidades: 0,
  mensalidade_centavos: 0,
  mensalidade_trecho: "",
  exito_percentual: 30,
  exito_minimo_centavos: 80000,
  exito_trecho: "o escritório receberá 30% (trinta por cento) do proveito econômico obtido, nunca menos que R$ 800,00",
  acordo_percentual: 25,
  acordo_trecho: "Havendo acordo, o percentual será de 25% (vinte e cinco por cento)",
  audiencia_centavos: 30000,
  audiencia_trecho: "Por audiência realizada será devido o valor de R$ 300,00",
  recurso_centavos: 45000,
  recurso_trecho: "por recurso interposto em favor do CONTRATANTE, R$ 450,00",
  multa_percentual: 2,
  juros_percentual_mes: 1,
  atraso_trecho: "à multa de 2% e juros de 1% ao mês",
  observacoes: "",
};

describe("the words of a value", () => {
  it("reads money, percents and counts as the contract writes them", () => {
    assert.ok(moneyIn("a quantia de R$ 1.500,00 (mil e quinhentos reais)").includes(150000));
    const both = moneyIn("R$1500,00 e R$ 300");
    assert.ok(both.includes(150000) && both.includes(30000));
    assert.ok(percentsIn("30% (trinta por cento)").includes(30));
    assert.ok(percentsIn("vinte e cinco por cento").includes(25));
    assert.ok(percentsIn("2,5 % ao mês").includes(2.5));
    assert.ok(countsIn("em 10 (dez) parcelas de R$ 300,00").includes(10));
    assert.ok(!countsIn("em 10 (dez) parcelas de R$ 300,00").includes(300));
  });

  it("finds an excerpt in the contract whatever its accents, case or spacing, and its pieces between ellipses", () => {
    assert.equal(excerptIn("ESCRITORIO RECEBERA 30%", CONTRACT), true);
    assert.equal(excerptIn("Em caso de êxito ... nunca menos que R$ 800,00", CONTRACT), true);
    assert.equal(excerptIn("nunca menos que R$ 800,00 ... Em caso de êxito", CONTRACT), false);
    assert.equal(excerptIn("o escritório receberá 40% do proveito", CONTRACT), false);
  });
});

describe("readFeeTermsOutput", () => {
  it("fills every value whose words the contract has, as fin.fee_terms names it", () => {
    const read = readFeeTermsOutput(ANSWER, CONTRACT);
    assert.equal(read.isContract, true);
    assert.deepEqual(read.dropped, []);
    assert.deepEqual(read.fees, {
      entry_cents: 150000,
      installments: 3,
      installment_cents: 50000,
      success_percent: 30,
      success_min_cents: 80000,
      settlement_percent: 25,
      hearing_cents: 30000,
      appeal_cents: 45000,
      late_fine_percent: 2,
      late_interest_percent: 1,
    });
    assert.deepEqual([...read.read].sort(), Object.keys(read.fees).sort());
  });

  it("leaves out a value the contract's words do not say, and one read from words it does not have", () => {
    const read = readFeeTermsOutput(
      {
        ...ANSWER,
        entrada_centavos: 200000,
        exito_percentual: 35,
        parcelas: 4,
        audiencia_trecho: "Por audiência será devido R$ 300,00",
      },
      CONTRACT,
    );
    for (const field of ["entry_cents", "success_percent", "hearing_cents", "installments", "installment_cents"]) {
      assert.ok(read.dropped.includes(field as never), field);
      assert.equal(read.fees[field as keyof typeof read.fees], undefined, field);
    }
    // The minimum is read from the same words as the percent, and stands on its own.
    assert.equal(read.fees.success_min_cents, 80000);
  });

  it("fills nothing of a text that is no fee contract, and keeps the note plain", () => {
    const read = readFeeTermsOutput(
      { ...ANSWER, e_contrato_de_honorarios: false, observacoes: "É uma procuração — não um contrato!" },
      CONTRACT,
    );
    assert.equal(read.isContract, false);
    assert.deepEqual(read.read, []);
    assert.deepEqual(read.fees, {});
    assert.equal(read.note, "É uma procuração, não um contrato.");
  });

  it("drops the marks of a model from the note, and fills nothing of an answer it cannot read", () => {
    assert.equal(
      readFeeTermsOutput({ ...ANSWER, observacoes: "Confira [[NOME]] o mínimo." }, CONTRACT).note,
      "Confira o mínimo.",
    );
    assert.deepEqual(readFeeTermsOutput(null, CONTRACT).fees, {});
    assert.deepEqual(readFeeTermsOutput("texto", CONTRACT).read, []);
  });
});
