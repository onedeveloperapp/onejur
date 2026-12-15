import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  fifthWorkingDay,
  guidesDay,
  monthLabel,
  monthOf,
  monthParam,
  nextMonth,
  PAYROLL_RULE,
  PAYROLL_TASK,
  payDayFits,
  payrollReadingOf,
  payrollStanding,
  payrollTotals,
  previousMonth,
  recentMonths,
} from "./folha.ts";

describe("the month's payroll (folha-v1)", () => {
  it("names its version and its reading", () => {
    assert.equal(PAYROLL_RULE, "folha-v1");
    assert.equal(PAYROLL_TASK, "equipe.folha.leitura");
  });

  it("reads a month from an address or a day, and refuses what is none", () => {
    assert.equal(monthOf("2026-11"), "2026-11-01");
    assert.equal(monthOf("2026-11-23"), "2026-11-01");
    assert.equal(monthOf("2026-13"), null);
    assert.equal(monthOf("novembro"), null);
    assert.equal(monthOf(null), null);
  });

  it("goes back and forth across the year", () => {
    assert.equal(previousMonth("2026-01-15"), "2025-12-01");
    assert.equal(previousMonth("2026-12-03"), "2026-11-01");
    assert.equal(nextMonth("2026-12-01"), "2027-01-01");
    assert.deepEqual(recentMonths("2026-02-10", 3), ["2026-02-01", "2026-01-01", "2025-12-01"]);
    assert.equal(monthLabel("2026-11-01"), "11/2026");
    assert.equal(monthParam("2026-11-01"), "2026-11");
  });

  it("proposes the fifth working day of the month after, Saturday counted, Sunday and national holidays not", () => {
    // December 2026: Tuesday 1st, 2, 3, 4, 5 (Saturday).
    assert.equal(fifthWorkingDay("2026-11-01"), "2026-12-05");
    // January 2027 starts on a Friday, a national holiday: 2 (Saturday), 4, 5, 6, 7.
    assert.equal(fifthWorkingDay("2026-12-01"), "2027-01-07");
    // May 2027: the 1st (Saturday) is Labour Day, the 2nd a Sunday: 3, 4, 5, 6, 7.
    assert.equal(fifthWorkingDay("2027-04-01"), "2027-05-07");
  });

  it("puts the charges on the 20th of the month after, and takes a day of pay within two months", () => {
    assert.equal(guidesDay("2026-11-01"), "2026-12-20");
    assert.equal(guidesDay("2026-12-01"), "2027-01-20");
    assert.equal(payDayFits("2026-11-01", "2026-12-05"), true);
    assert.equal(payDayFits("2026-11-01", "2027-01-01"), true);
    assert.equal(payDayFits("2026-11-01", "2027-01-02"), false);
    assert.equal(payDayFits("2026-11-01", "2026-10-31"), false);
    assert.equal(payDayFits("2026-11-01", "05/12/2026"), false);
  });
});

describe("the accountant's report as OneJur read it", () => {
  it("keeps each person with what was read, a value it could not read as none, never zero", () => {
    const read = payrollReadingOf({
      e_relatorio_de_folha: true,
      competencia: "2026-11",
      pessoas: [
        {
          nome: " Joana  Lima Teste ",
          cpf: "529.982.247-25",
          bruto_centavos: 480000,
          encargos_centavos: 163200,
          beneficios_centavos: -1,
          liquido_centavos: 398240,
        },
        { nome: "X", cpf: "", bruto_centavos: 1, encargos_centavos: 1, beneficios_centavos: 1, liquido_centavos: 1 },
        {
          nome: "Pedro Alves Teste",
          cpf: "111.111.111-11",
          bruto_centavos: 999999999999,
          encargos_centavos: 0,
          beneficios_centavos: 0,
          liquido_centavos: 0,
        },
      ],
      observacoes: "Confira a página 2 — ficou cortada!",
    });
    assert.equal(read.isPayroll, true);
    assert.equal(read.month, "2026-11-01");
    assert.deepEqual(read.lines, [
      {
        name: "Joana Lima Teste",
        cpf: "52998224725",
        cents: { gross: 480000, charges: 163200, benefits: null, net: 398240 },
      },
      { name: "Pedro Alves Teste", cpf: null, cents: { gross: null, charges: 0, benefits: 0, net: 0 } },
    ]);
    assert.equal(read.note, "Confira a página 2, ficou cortada.");
  });

  it("reads nothing of an answer of another shape", () => {
    assert.deepEqual(payrollReadingOf(null), { isPayroll: false, month: null, lines: [], note: "" });
    assert.deepEqual(payrollReadingOf({ pessoas: "não" }).lines, []);
  });
});

describe("where a month stands", () => {
  const line = (personId: string | null, setAside = false, net: number | null = 100) => ({
    personId,
    setAside,
    cents: { gross: 200, charges: 50, benefits: 10, net },
  });

  it("closes only when every line is the Time's or set aside and every value is there", () => {
    assert.deepEqual(payrollStanding([line("p1"), line(null, true)]), {
      unmatched: 0,
      missingValues: 0,
      kept: 1,
      closable: true,
    });
    assert.equal(payrollStanding([line("p1"), line(null)]).closable, false);
    assert.equal(payrollStanding([line("p1", false, null)]).missingValues, 1);
    assert.equal(payrollStanding([line(null, true)]).closable, false, "a month with nothing kept does not close");
    assert.equal(payrollStanding([]).closable, false);
  });

  it("sums only what the payroll keeps", () => {
    assert.deepEqual(payrollTotals([line("p1"), line("p2"), line(null, true)]), {
      gross: 400,
      charges: 100,
      benefits: 20,
      net: 200,
    });
  });
});
