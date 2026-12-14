// What the area of each lawsuit an X-ray read is told by (parity TB-035): one sign per lawsuit, its kind from its class
// or unit, the INSS from its texts, and never an airline (the passenger module's area shows only by choice).
import { describe, expect, it } from "vitest";
import type { DjenCommunication } from "@onejur/courts/types";
import { areaSignsOf, xrayCounts } from "./xray.ts";

const item = (over: Partial<DjenCommunication>): DjenCommunication =>
  ({
    hash: "h",
    court: "TJGO",
    cnj: "00000018820998090001",
    availableOn: "2099-03-02",
    kind: "Intimação",
    documentType: null,
    text: "Texto de teste.",
    link: null,
    unit: null,
    className: null,
    active: true,
    cancelReason: null,
    ...over,
  }) as DjenCommunication;

describe("areaSignsOf", () => {
  it("reads one sign per lawsuit, with its kind and the INSS its texts name", () => {
    const signs = areaSignsOf([
      item({ unit: "1º Juizado Especial Cível de Goiânia" }),
      item({ className: "Procedimento do Juizado Especial Cível", text: "Companhia aérea de teste." }),
      item({ cnj: "00000028820994013500", court: "TRF1", className: "Procedimento Comum", text: "Réu: INSS." }),
      item({ cnj: "12345" }),
    ]);
    expect(signs).toEqual([
      {
        court: "TJGO",
        className: "Procedimento do Juizado Especial Cível",
        kind: "juizado",
        airline: false,
        inss: false,
      },
      { court: "TRF1", className: "Procedimento Comum", kind: "comum", airline: false, inss: true },
    ]);
    expect(xrayCounts([item({})]).lawsuits).toBe(1);
  });
});
