import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { FORGOTTEN, forgets, KEEP_RULE, KEEP_YEARS, KEPT, keptFrom } from "./guarda.ts";

describe("how long the books keep who a movement was of (guarda-v1)", () => {
  it("names its version and keeps six years when the setting says nothing", () => {
    assert.equal(KEEP_RULE, "guarda-v1");
    assert.equal(KEEP_YEARS, 6);
  });

  it("counts the years from the movement's own day", () => {
    assert.equal(keptFrom("2032-12-15"), "2026-12-15");
    assert.equal(keptFrom("2032-12-15", 5), "2027-12-15");
    assert.equal(keptFrom("2034-02-28", 6), "2028-02-28");
    // A 29th of February of a year that has none is the 28th.
    assert.equal(keptFrom("2028-02-29", 6), "2022-02-28");
  });

  it("forgets a movement only before the day it keeps from", () => {
    assert.equal(forgets("2026-12-14", "2032-12-15"), true);
    assert.equal(forgets("2026-12-15", "2032-12-15"), false);
    assert.equal(forgets("2031-01-01", "2032-12-15"), false);
    assert.equal(forgets("not a day", "2032-12-15"), false);
  });

  it("forgets who and what, and keeps what the fiscal record asks", () => {
    assert.deepEqual([...FORGOTTEN.entry], ["counterparty", "description", "case_id"]);
    assert.deepEqual([...FORGOTTEN.line], ["memo", "line_key", "ai_counterparty"]);
    for (const kept of ["cents", "occurred_on", "account_id", "category_id"]) {
      assert.ok((KEPT.entry as readonly string[]).includes(kept), kept);
      assert.ok(!(FORGOTTEN.entry as readonly string[]).includes(kept), kept);
    }
  });
});
