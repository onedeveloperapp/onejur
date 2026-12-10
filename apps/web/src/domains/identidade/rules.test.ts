import { describe, expect, it } from "vitest";
import { gateFor, maskEmail, nameOk, passwordMissing, safeNext } from "./rules.ts";

describe("the door's rules", () => {
  it("asks a name of three letters", () => {
    expect(nameOk("Al")).toBe(false);
    expect(nameOk("  Ana  ")).toBe(true);
  });

  it("says what a password lacks", () => {
    expect(passwordMissing("curta")).toEqual(["length", "upper", "symbol"]);
    expect(passwordMissing("SemSimbolo1")).toEqual(["symbol"]);
    expect(passwordMissing("Senha-Forte")).toEqual([]);
    expect(passwordMissing("ÁÉÍóúç#xyz")).toEqual([]);
  });

  it("masks an invited address, keeping its first letter and its domain", () => {
    expect(maskEmail("fundadora@exemplo.test")).toBe("f••••••••@exemplo.test");
    expect(maskEmail("a@exemplo.test")).toBe("a•••@exemplo.test");
    expect(maskEmail("sem-arroba")).toBe("•••");
  });

  it("sends only to a path of this app after signing in", () => {
    expect(safeNext("/casos/1")).toBe("/casos/1");
    expect(safeNext("https://outro.site")).toBe("/inicio");
    expect(safeNext("//outro.site")).toBe("/inicio");
    expect(safeNext("/\\outro.site")).toBe("/inicio");
    expect(safeNext(null, "/comecar")).toBe("/comecar");
  });

  it("sends each viewer where the gate says", () => {
    expect(gateFor({ code: "ok", operator: false }, "/inicio")).toBeNull();
    expect(gateFor({ code: "session_ended", operator: null }, "/inicio")).toBe("/entrar");
    expect(gateFor({ code: "factor_due", operator: null }, "/casos/1")).toBe("/entrar/fator?next=%2Fcasos%2F1");
    expect(gateFor({ code: "factor_missing", operator: null }, "/inicio")).toBe("/fator");
    expect(gateFor({ code: "no_firm", operator: false }, "/inicio")).toBe("/comecar");
    expect(gateFor({ code: "no_firm", operator: true }, "/inicio")).toBe("/admin");
  });
});
