import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  CLOSING_RULE,
  isGreen,
  lastDayOf,
  monthBefore,
  monthOf,
  monthOneCloses,
  nextClosingRun,
  oneCloses,
  personMayClose,
} from "./fechamento-do-mes.ts";

const GREEN = { lines: 0, accounts: 0, apart: 0 };

describe("the closing of a month (fechamento-do-mes-v1)", () => {
  it("names its version", () => {
    assert.equal(CLOSING_RULE, "fechamento-do-mes-v1");
  });

  it("reads a month by its first day, the one before and its last day", () => {
    assert.equal(monthOf("2026-11-18"), "2026-11-01");
    assert.equal(monthBefore("2026-01-25"), "2025-12-01");
    assert.equal(monthBefore("2026-11-25"), "2026-10-01");
    assert.equal(lastDayOf("2028-02-10"), "2028-02-29");
    assert.equal(lastDayOf("2026-02-01"), "2026-02-28");
    assert.equal(lastDayOf("2026-12-31"), "2026-12-31");
  });

  it("is green only with nothing on its list", () => {
    assert.equal(isGreen(GREEN), true);
    assert.equal(isGreen({ ...GREEN, lines: 1 }), false);
    assert.equal(isGreen({ ...GREEN, accounts: 1 }), false);
    assert.equal(isGreen({ ...GREEN, apart: 2 }), false);
  });

  it("lets OneJur close the month before from the 25th on, never before", () => {
    assert.equal(monthOneCloses("2026-12-24"), null);
    assert.equal(monthOneCloses("2026-12-25"), "2026-11-01");
    assert.equal(monthOneCloses("2026-12-31"), "2026-11-01");
    assert.equal(monthOneCloses("2027-01-25"), "2026-12-01");
  });

  it("lets a person close an ended month with its list green, once, with the books open on its last day", () => {
    const base = { month: "2026-10-01", today: "2026-11-03", openedOn: "2026-09-10", closed: false, check: GREEN };
    assert.equal(personMayClose(base), null);
    assert.equal(personMayClose({ ...base, month: "2026-11-01" }), "month_open");
    assert.equal(personMayClose({ ...base, check: { ...GREEN, lines: 3 } }), "not_green");
    assert.equal(personMayClose({ ...base, closed: true }), "already_closed");
    assert.equal(personMayClose({ ...base, openedOn: null }), "before_books");
    assert.equal(personMayClose({ ...base, openedOn: "2026-11-01" }), "before_books");
    assert.equal(personMayClose({ ...base, openedOn: "2026-10-31" }), null);
  });

  it("closes for OneJur only the month due, green, untouched, with the books open on its last day", () => {
    const candidate = { month: "2026-11-01", openedOn: "2026-10-01", touched: false, check: GREEN };
    assert.equal(oneCloses(candidate, "2026-12-25"), true);
    assert.equal(oneCloses(candidate, "2026-12-24"), false, "before the 25th");
    assert.equal(oneCloses({ ...candidate, month: "2026-10-01" }, "2026-12-25"), false, "an older month");
    assert.equal(oneCloses({ ...candidate, touched: true }, "2026-12-25"), false, "a person reopened it");
    assert.equal(oneCloses({ ...candidate, check: { ...GREEN, apart: 1 } }, "2026-12-25"), false, "not green");
    assert.equal(oneCloses({ ...candidate, openedOn: "2026-12-01" }, "2026-12-25"), false, "books opened after it");
    assert.equal(oneCloses({ ...candidate, openedOn: null }, "2026-12-25"), false, "books closed");
  });

  it("runs next on the 25th at 9h of Brasília", () => {
    assert.equal(nextClosingRun(new Date("2026-12-15T10:00:00Z")).toISOString(), "2026-12-25T12:00:00.000Z");
    assert.equal(nextClosingRun(new Date("2026-12-25T12:00:00Z")).toISOString(), "2027-01-25T12:00:00.000Z");
    assert.equal(nextClosingRun(new Date("2026-12-31T23:00:00Z")).toISOString(), "2027-01-25T12:00:00.000Z");
  });
});
