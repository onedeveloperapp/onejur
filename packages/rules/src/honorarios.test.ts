import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { actFee, addMonths, feeBills, lateCharge, successFee } from "@onejur/rules/honorarios";

const NONE = { entryCents: 0, installments: 0, installmentCents: 0, monthlyCents: 0, monthlyMonths: 0 };

describe("a case's fees as bills", () => {
  it("writes the entry a week later and each installment a month apart", () => {
    const { rule, bills } = feeBills(
      { ...NONE, entryCents: 100_000, installments: 3, installmentCents: 50_000 },
      "2026-12-15",
    );
    assert.equal(rule, "honorarios-v1");
    assert.deepEqual(
      bills.map((b) => [b.key, b.cents, b.dueOn, b.index, b.total]),
      [
        ["entrada", 100_000, "2026-12-22", null, null],
        ["parcela:1", 50_000, "2027-01-15", 1, 3],
        ["parcela:2", 50_000, "2027-02-15", 2, 3],
        ["parcela:3", 50_000, "2027-03-15", 3, 3],
      ],
    );
  });

  it("writes the monthly fee from the month after, as many months as it says", () => {
    const { bills } = feeBills({ ...NONE, monthlyCents: 30_000, monthlyMonths: 2 }, "2026-01-31");
    assert.deepEqual(
      bills.map((b) => [b.key, b.dueOn]),
      [
        ["mensalidade:1", "2026-02-28"],
        ["mensalidade:2", "2026-03-31"],
      ],
    );
  });

  it("writes nothing for fees of only a success share", () => {
    assert.deepEqual(feeBills(NONE, "2026-12-15").bills, []);
  });

  it("moves a day by months keeping the month's last day", () => {
    assert.equal(addMonths("2027-01-31", 1), "2027-02-28");
    assert.equal(addMonths("2026-12-15", 1), "2027-01-15");
  });
});

describe("the success fee of an alvará", () => {
  const base = { successPercent: 30, successMinCents: 0, settlementPercent: null, settlement: false };

  it("is the case's percent of what arrived", () => {
    assert.deepEqual(successFee({ ...base, receivedCents: 1_000_000 }), {
      rule: "exito-v1",
      cents: 300_000,
      percent: 30,
    });
  });

  it("takes the settlement's percent for a settlement", () => {
    assert.equal(
      successFee({ ...base, settlementPercent: 20, settlement: true, receivedCents: 1_000_000 }).cents,
      200_000,
    );
    assert.equal(
      successFee({ ...base, settlementPercent: 20, settlement: false, receivedCents: 1_000_000 }).cents,
      300_000,
    );
  });

  it("never goes under the minimum", () => {
    assert.equal(successFee({ ...base, successMinCents: 400_000, receivedCents: 1_000_000 }).cents, 400_000);
  });

  it("is nothing when the case charges no success share", () => {
    assert.equal(
      successFee({ ...base, successPercent: 0, successMinCents: 50_000, receivedCents: 1_000_000 }).cents,
      0,
    );
  });
});

describe("the fee per act", () => {
  const base = { hearingCents: 40_000, appealCents: 90_000, booksOpenedOn: "2026-12-01", fromHistory: false };

  it("owes the hearing's fee for a hearing held after the books opened", () => {
    assert.deepEqual(actFee({ ...base, act: "hearing", actOn: "2026-12-10" }), {
      rule: "honorario-por-ato-v1",
      owed: true,
      cents: 40_000,
    });
    assert.equal(actFee({ ...base, act: "appeal", actOn: "2026-12-10" }).owed, true);
  });

  it("owes nothing before the books, with them closed, of the history or with no fee", () => {
    assert.deepEqual(actFee({ ...base, act: "hearing", actOn: "2026-11-30" }), {
      rule: "honorario-por-ato-v1",
      owed: false,
      why: "before_books",
    });
    assert.equal(actFee({ ...base, booksOpenedOn: null, act: "hearing", actOn: "2026-12-10" }).owed, false);
    assert.equal(actFee({ ...base, fromHistory: true, act: "hearing", actOn: "2026-12-10" }).owed, false);
    assert.equal(actFee({ ...base, appealCents: 0, act: "appeal", actOn: "2026-12-10" }).owed, false);
  });
});

describe("the contract's fine and interest on a late fee", () => {
  it("asks the fine once and the interest by the days", () => {
    // 15 days late on R$ 1.000,00 at 2% and 1% a month: R$ 20,00 and R$ 5,00.
    assert.deepEqual(lateCharge(100_000, "2026-12-01", "2026-12-16", 2, 1), {
      days: 15,
      fineCents: 2_000,
      interestCents: 500,
      totalCents: 102_500,
    });
  });

  it("asks nothing on the day or before", () => {
    assert.equal(lateCharge(100_000, "2026-12-16", "2026-12-16", 2, 1).totalCents, 100_000);
  });
});
