// The books' reports as pure rules of reading (FI-012, FI-067 to FI-075, FI-079): a report read only when it is one, the
// result of a month, the weeks with the balance each leaves, the month in the address within the books' months, the
// accountant's package with no client's name and the file of the entries in the screens' words.
import { describe, expect, it } from "vitest";
import {
  accountantPackage,
  entriesSheet,
  entriesTable,
  monthOfAddress,
  monthStep,
  readExportRows,
  readForecast,
  readOverdue,
  readPackage,
  readReport,
  result,
} from "./relatorios.ts";
import { exportWords, packageWords } from "./relatorios-words.ts";

const LINES = {
  dre: [
    { line: "receita", category: "Honorários contratuais", cents: 100000 },
    { line: "deducao", category: "Tributos", cents: -5000 },
    { line: "despesa", category: "Aluguel", cents: -30000 },
  ],
  distribution: 10000,
  losses: 2000,
  taxes: true,
  dfc: [
    { line: "operacional", cents: 65000 },
    { line: "clientes", cents: 50000 },
  ],
  centers: [],
  partners: [],
};

describe("the report of a month", () => {
  it("is read only when it is one, and a read that failed is never a month", () => {
    expect(readReport(null)).toBeNull();
    expect(readReport({ month: "2099-01-01" })).toBeNull();
    const report = readReport({
      month: "2099-01-01",
      today: "2099-02-10",
      opened_on: "2098-12-01",
      current: LINES,
      previous: {},
      last_year: {},
      closing: { closed_at: "2099-02-25T12:00:00Z", by_one: true, changed_after: 2 },
      check: { lines: 0, accounts: 1, apart: 0 },
      budget: { rows: [{ category_id: "c1", category: "Aluguel", kind: "expense", planned: 25000, actual: 30000 }] },
    });
    expect(report?.closing).toMatchObject({ byOne: true, changedAfter: 2, reopenedAt: null });
    expect(report?.check).toEqual({ lines: 0, accounts: 1, apart: 0 });
    expect(report?.previous.dre).toEqual([]);
  });

  it("results in the revenue less deductions, costs, expenses and losses, the profits below it", () => {
    const lines = readReport({
      month: "2099-01-01",
      today: "2099-02-10",
      opened_on: "2098-12-01",
      current: LINES,
    })!.current;
    expect(result(lines)).toBe(100000 - 5000 - 30000 - 2000);
  });

  it("carries the balance week by week", () => {
    const forecast = readForecast({
      today: "2099-01-05",
      balance: 1000,
      weeks: [
        { starts_on: "2099-01-05", in_cents: 500, out_cents: 200 },
        { starts_on: "2099-01-12", in_cents: 0, out_cents: 2000 },
      ],
      expected: { cents: 9000, final_cents: 3000, lawsuits: 2, cases: 1 },
    });
    expect(forecast?.weeks.map((week) => week.balance)).toEqual([1300, -700]);
    expect(forecast?.expected).toEqual({ cents: 9000, finalCents: 3000, lawsuits: 2, cases: 1 });
    expect(readForecast({ today: "2099-01-05" })).toBeNull();
  });

  it("reads the late values only for who reads the books", () => {
    expect(readOverdue(null)).toBeNull();
    expect(
      readOverdue({
        count: 1,
        cents: 10000,
        oldest: "2099-01-01",
        first: [{ id: "b1", due_on: "2099-01-01", cents: 10000, case_number: 3 }],
      }),
    ).toMatchObject({ count: 1, oldest: "2099-01-01", first: [{ id: "b1", caseNumber: 3 }] });
  });
});

describe("the month in the address", () => {
  it("stays within the books' months and today's", () => {
    expect(monthOfAddress("2099-01", "2099-03-10", null)).toBe("2099-01-01");
    expect(monthOfAddress("2099-05", "2099-03-10", null)).toBe("2099-03-01");
    expect(monthOfAddress("2098-01", "2099-03-10", "2098-12-05")).toBe("2098-12-01");
    expect(monthOfAddress("janeiro", "2099-03-10", null)).toBe("2099-03-01");
    expect(monthStep("2099-01-01", -1)).toBe("2098-12");
    expect(monthStep("2099-12-01", 1)).toBe("2100-01");
  });
});

describe("the accountant's package", () => {
  it("writes the sheets of the month with no client's name, each case by its number", () => {
    const data = readPackage({
      month: "2099-01-01",
      firm: "Escritório de Teste",
      lines: LINES,
      invoices: [{ cents: 100000, competence: "2099-01-01", case_number: 12, invoice: "457" }],
      movement: [
        {
          day: "2099-01-10",
          account: "Caixa",
          kind: "income",
          category: "Honorários contratuais",
          center: null,
          cents: 100000,
          case_number: 12,
          by_one: true,
        },
      ],
    })!;
    const sheets = accountantPackage(data, packageWords(), "janeiro de 2099");
    expect(sheets.map((sheet) => sheet.sheet)).toEqual([
      "Sobre este arquivo",
      "DRE",
      "Fluxo de caixa",
      "Movimento",
      "Notas fiscais",
    ]);
    expect(sheets[3]?.rows[0]).toEqual([
      "2099-01-10",
      "Caixa",
      "Receita",
      "Honorários contratuais",
      "Sem centro de custo",
      1000,
      "#12",
      "Sim",
    ]);
    expect(sheets[1]?.rows.at(-2)).toEqual(["Resultado", 630]);
    expect(JSON.stringify(sheets)).not.toContain("Maria");
    expect(readPackage({ month: "2099-01-01" })).toBeNull();
  });
});

describe("the file of the entries", () => {
  const rows = readExportRows({
    rows: [
      {
        occurred_on: "2099-01-10",
        competence_on: "2099-01-01",
        kind: "expense",
        cents: -30000,
        account: "Caixa",
        category: "Aluguel",
        counterparty: "Imobiliária Teste",
        by_one: false,
        cancelled_reason: "Foi engano",
      },
    ],
  })!;

  it("says each value in the screens' words, the value in reais", () => {
    const sheet = entriesSheet(rows, exportWords());
    expect(sheet.rows[0]).toEqual([
      "2099-01-10",
      "Despesa",
      "Caixa",
      "Aluguel",
      null,
      "Imobiliária Teste",
      null,
      null,
      -300,
      "Pessoa",
      "Cancelado: Foi engano",
    ]);
    const table = entriesTable(rows, exportWords());
    expect(table.rows[0]?.[0]).toBe("10/01/2099");
    expect(table.columns).toHaveLength(7);
    expect(readExportRows({})).toBeNull();
  });
});
