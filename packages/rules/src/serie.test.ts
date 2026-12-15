import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { findSeries, nextSeriesDue, seriesKey, seriesKnobs, takenKey, wholeMonths, type SeriesMove } from "./serie.ts";

const move = (occurredOn: string, cents: number, over: Partial<SeriesMove> = {}): SeriesMove => ({
  direction: "pay",
  counterparty: "Imobiliária Exemplo Ltda",
  memo: null,
  categoryId: "cat-rent",
  cents,
  occurredOn,
  ...over,
});

const MONTHS = ["2099-01", "2099-02", "2099-03"];

describe("what tells a bill apart", () => {
  it("is the counterparty's words, else the memo's without numbers", () => {
    assert.equal(seriesKey("Imobiliária Exemplo Ltda.", "PIX 123"), "imobiliaria-exemplo-ltda");
    assert.equal(seriesKey(null, "PAG BOLETO 0012 ENERGIA SA 4455"), "pag-boleto-energia-sa");
    assert.equal(seriesKey(null, "1234 55"), null);
    assert.equal(takenKey("receive", "Cliente Exemplo"), "receive|cliente-exemplo");
  });
});

describe("a series of what repeats", () => {
  it("is made of one movement in each of the last whole months, within the spread", () => {
    const found = findSeries(
      [move("2099-01-05", 250000), move("2099-02-06", 250000), move("2099-03-04", 260000)],
      MONTHS,
      new Set(),
    );
    assert.equal(found.length, 1);
    assert.deepEqual(found[0], {
      direction: "pay",
      matchKey: "imobiliaria-exemplo-ltda",
      counterparty: "Imobiliária Exemplo Ltda",
      categoryId: "cat-rent",
      cents: 250000,
      day: 5,
    });
  });
  it("is not made with a month missing, two in a month, a value too far or a key taken", () => {
    const three = [move("2099-01-05", 250000), move("2099-02-06", 250000), move("2099-03-04", 250000)];
    assert.equal(findSeries(three.slice(0, 2), MONTHS, new Set()).length, 0);
    assert.equal(findSeries([...three, move("2099-03-20", 1000)], MONTHS, new Set()).length, 0);
    assert.equal(findSeries([three[0]!, three[1]!, move("2099-03-04", 310000)], MONTHS, new Set()).length, 0);
    assert.equal(findSeries(three, MONTHS, new Set(["pay|imobiliaria-exemplo-ltda"])).length, 0);
  });
  it("keeps each way apart and never takes a day after the 28th", () => {
    const found = findSeries(
      [
        move("2099-01-30", 10000, { direction: "receive", counterparty: "Cliente Exemplo" }),
        move("2099-02-28", 10000, { direction: "receive", counterparty: "Cliente Exemplo" }),
        move("2099-03-31", 10000, { direction: "receive", counterparty: "Cliente Exemplo" }),
      ],
      MONTHS,
      new Set(),
    );
    assert.equal(found[0]?.direction, "receive");
    assert.equal(found[0]?.day, 28);
  });
});

describe("the next bill of a series", () => {
  it("falls on its day this month, or the next once it passed, within the days ahead", () => {
    assert.equal(nextSeriesDue({ day: 20, lastDueOn: null }, "2099-04-10"), "2099-04-20");
    assert.equal(nextSeriesDue({ day: 5, lastDueOn: null }, "2099-04-10"), "2099-05-05");
    assert.equal(nextSeriesDue({ day: 20, lastDueOn: "2099-04-20" }, "2099-04-25"), "2099-05-20");
    assert.equal(nextSeriesDue({ day: 20, lastDueOn: "2099-04-20" }, "2099-04-10"), null);
    assert.equal(nextSeriesDue({ day: 20, lastDueOn: "2099-05-20" }, "2099-04-10"), null);
  });
});

describe("the months and the knobs", () => {
  it("looks at the whole months before today's", () => {
    assert.deepEqual(wholeMonths("2099-04-10", 3), MONTHS);
    assert.deepEqual(wholeMonths("2100-01-02", 2), ["2099-11", "2099-12"]);
  });
  it("reads the setting within its bounds", () => {
    assert.deepEqual(seriesKnobs({ series_months: 4, series_spread_percent: 500 }), {
      months: 4,
      spreadPercent: 20,
      aheadDays: 31,
    });
  });
});
