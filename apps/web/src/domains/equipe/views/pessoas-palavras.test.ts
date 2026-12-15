// The words of the Time and the payroll said on the server: a CPF in a list shows only its middle, a bond says where its
// pay goes, every refusal of the part has its words, and a code with none gets the general ones.
import { describe, expect, it } from "vitest";
import {
  bondWord,
  cpfMiddle,
  cpfWhole,
  dayWord,
  PESSOAS_CODES,
  payWayWord,
  pessoasRefusal,
} from "./pessoas-palavras.ts";
import { t } from "./words.ts";

describe("the words of the Time and the payroll", () => {
  it("shows only the middle of a CPF in a list, and the whole one in the person's panel", () => {
    expect(cpfMiddle("12345678909")).toBe("***.456.789-**");
    expect(cpfMiddle(null)).toBeNull();
    expect(cpfWhole("12345678909")).toBe("123.456.789-09");
  });

  it("says a bond and where its pay goes, and that a bond is still to say", () => {
    expect(bondWord("estagiario")).toBe("Estagiário");
    expect(payWayWord("estagiario")).toBe("pela folha");
    expect(payWayWord("prestador")).toBe("pelas contas a pagar");
    expect(payWayWord("socio")).toBe("pela participação nos livros");
    expect(bondWord(null)).toBe(t("time.bond_none"));
    expect(payWayWord(null)).toBeNull();
  });

  it("says a day as a person reads it", () => {
    expect(dayWord("2099-01-10")).toBe("10/01/2099");
    expect(dayWord(null)).toBe("");
  });

  it("has words for every refusal of the part, and the general ones for a code it does not know", () => {
    for (const code of PESSOAS_CODES) expect(pessoasRefusal(code)).not.toBe(t("error.failed"));
    expect(pessoasRefusal("nao_existe")).toBe(t("error.failed"));
  });
});
