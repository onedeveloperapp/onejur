// Money as the payroll's screens say and take it.
import { describe, expect, it } from "vitest";
import { centsFromTyped, moneyOf, typedOf } from "./pessoas-dinheiro.ts";

describe("the payroll's money", () => {
  it("says cents as reais, and nothing for none", () => {
    expect(moneyOf(480000).replace(/\s/gu, " ")).toBe("R$ 4.800,00");
    expect(moneyOf("398240").replace(/\s/gu, " ")).toBe("R$ 3.982,40");
    expect(moneyOf(null)).toBe("");
    expect(typedOf(480000)).toBe("4.800,00");
  });

  it("takes what a person types, in the ways people type it", () => {
    expect(centsFromTyped("4.800,00")).toBe(480000);
    expect(centsFromTyped("4800")).toBe(480000);
    expect(centsFromTyped("4800,5")).toBe(480050);
    expect(centsFromTyped("4800.50")).toBe(480050);
    expect(centsFromTyped("R$ 1.234,56")).toBe(123456);
    expect(centsFromTyped("")).toBeNull();
    expect(centsFromTyped("abc")).toBeNull();
    expect(centsFromTyped("-10")).toBeNull();
  });
});
