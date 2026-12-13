import { describe, expect, it } from "vitest";
import { readSource } from "./source.ts";

describe("a citation typed into the library (IA-051)", () => {
  it("reads one source into the reader's key and words", () => {
    const read = readSource("art. 14 do CDC");
    expect(read).toMatchObject({ ok: true, key: "lei::8078#14", citation: "art. 14 da Lei nº 8.078" });
  });

  it("keeps the platform's keys", () => {
    expect(readSource("Tema 210 do STF")).toMatchObject({ ok: true, key: "tema:STF:210" });
    expect(readSource("art. 19 do Decreto nº 5.910/2006")).toMatchObject({ ok: true, key: "decreto::5910/2006#19" });
  });

  it("refuses half a source, saying what it lacks", () => {
    expect(readSource("Súmula 387")).toEqual({ ok: false, code: "citation_no_issuer" });
    expect(readSource("o art. 14 do referido diploma")).toEqual({ ok: false, code: "citation_no_norm" });
  });

  it("refuses nothing read, or more than one source", () => {
    expect(readSource("a cobrança indevida")).toEqual({ ok: false, code: "citation_none" });
    expect(readSource("art. 14 do CDC e Súmula 387 do STJ")).toEqual({ ok: false, code: "citation_many" });
  });
});
