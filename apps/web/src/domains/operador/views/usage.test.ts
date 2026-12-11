import { describe, expect, it } from "vitest";
import { usageTotals, type UsageDay } from "./usage.ts";

const day = (over: Partial<UsageDay>): UsageDay => ({
  ago: 0,
  kind: "conta.criada",
  description: "Uma conta de pessoa foi criada.",
  actor: "pessoa",
  is_test: false,
  count: 1,
  ...over,
});

describe("what happened in the platform, by event", () => {
  it("sums the days of an event and says how many are of the last seven", () => {
    const [accounts] = usageTotals([day({ ago: 0, count: 2 }), day({ ago: 6, count: 1 }), day({ ago: 7, count: 4 })]);
    expect(accounts).toMatchObject({ kind: "conta.criada", total: 7, week: 3, byOneJur: 0, tests: 0 });
  });

  it("counts what a test did apart from every other number", () => {
    const [accounts] = usageTotals([day({ count: 2 }), day({ is_test: true, count: 5, actor: "onejur" })]);
    expect(accounts).toMatchObject({ total: 2, week: 2, byOneJur: 0, tests: 5 });
  });

  it("says how many OneJur did, and puts the most frequent event first", () => {
    const totals = usageTotals([
      day({ count: 1 }),
      day({ kind: "assinatura.ativa", actor: "onejur", count: 3 }),
      day({ kind: "assinatura.ativa", actor: "pessoa", count: 1 }),
    ]);
    expect(totals.map((t) => t.kind)).toEqual(["assinatura.ativa", "conta.criada"]);
    expect(totals[0]).toMatchObject({ total: 4, byOneJur: 3 });
  });

  it("has nothing to say of a platform where nothing happened", () => {
    expect(usageTotals([])).toEqual([]);
  });
});
