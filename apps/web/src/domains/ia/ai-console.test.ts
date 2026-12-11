import { describe, expect, it } from "vitest";
import { approvedAsCame, dollars as said, everyDay, reais, readConsole, readSpend } from "./ai-console.ts";

/** The words with Intl's non-breaking spaces as plain ones. */
const dollars = (micros: number) => said(micros).replace(/\s/gu, " ");

describe("the console of AI", () => {
  it("says a cost under a cent as such, never as zero", () => {
    expect(dollars(0)).toBe("US$ 0,00");
    expect(dollars(300)).toBe("< US$ 0,01");
    expect(dollars(1_234_567)).toBe("US$ 1,23");
    expect(reais(1_000_000, null)).toBeNull();
    expect(reais(1_000_000, 5.5)?.replace(/\s/gu, " ")).toBe("R$ 5,50");
  });

  it("fills the days that cost nothing", () => {
    const days = everyDay([{ day: "2026-12-10", cost: 900, calls: 3, unpriced: 0 }], "2026-12-08", "2026-12-11");
    expect(days.map((d) => [d.day, d.cost])).toEqual([
      ["2026-12-08", 0],
      ["2026-12-09", 0],
      ["2026-12-10", 900],
      ["2026-12-11", 0],
    ]);
  });

  it("measures a task by what a person decided", () => {
    expect(approvedAsCame({ task: "x", approved: 3, edited: 1, rejected: 0, returned: 0 })).toBe(75);
    expect(approvedAsCame({ task: "x", approved: 0, edited: 0, rejected: 0, returned: 0 })).toBeNull();
  });

  it("reads the admin answers, whatever is missing", () => {
    expect(readSpend(null)).toMatchObject({ days: [], firms: [], usdBrl: null });
    const read = readConsole({
      providers: [{ provider: "anthropic", has_key: null, in_force: "3" }],
      tasks: [{ key: "a.b", ceiling: "nonsense", general: null }],
      prices: {
        "z-model": { in: 1, out: 5 },
        "a-model": { in: 2, out: 10, longContext: { aboveTokensIn: 9, in: 3, out: 4 } },
      },
      usd_brl: 5.5,
    });
    expect(read.providers[0]).toMatchObject({ hasKey: null, inForce: 3 });
    expect(read.tasks[0]).toMatchObject({ ceiling: "autonomous", general: null, name: "a.b" });
    expect(read.prices.map((p) => p.model)).toEqual(["a-model", "z-model"]);
    expect(read.prices[0]?.longContext).toEqual({ aboveTokensIn: 9, in: 3, out: 4 });
    expect(read.usdBrl).toBe(5.5);
  });
});
