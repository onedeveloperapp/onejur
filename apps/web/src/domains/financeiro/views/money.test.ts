import { describe, expect, it } from "vitest";
import { centsOf, money, operatesBooks, readsBooks } from "./money.ts";

describe("money", () => {
  it("says cents as reais", () => {
    expect(money(123456)).toBe("R$ 1.234,56");
    expect(money(-2000)).toBe("-R$ 20,00");
    expect(money(-0)).toBe("R$ 0,00");
    expect(money("-0")).toBe("R$ 0,00");
  });
  it("reads what a person types", () => {
    expect(centsOf("1.234,56")).toBe(123456);
    expect(centsOf("1234,5")).toBe(123450);
    expect(centsOf("1234.56")).toBe(123456);
    expect(centsOf("1.234")).toBe(123400);
    expect(centsOf("R$ 20")).toBe(2000);
    expect(centsOf("0")).toBeNull();
    expect(centsOf("abc")).toBeNull();
    expect(centsOf("1,234,5")).toBeNull();
  });
  it("knows who reads and who enters", () => {
    expect(readsBooks("costs")).toBe(false);
    expect(readsBooks("view")).toBe(true);
    expect(operatesBooks("view")).toBe(false);
    expect(operatesBooks("configure")).toBe(true);
  });
});
