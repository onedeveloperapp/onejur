import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { candidateOf, chooseSample, sampleFull, type SampleCandidate } from "./sample.ts";

// Invented lawsuits of 2099, with their check digits: no real lawsuit carries them.
const A = "00001016320998260100";
const B = "00001024820998260100";
const C = "00001033320998260100";
const D = "00001041820998260100";
const E = "00001050420998190001";
const F = "00001068620998190001";

describe("the sample of the aggregators' comparative test", () => {
  it("keeps a civil lawsuit of a small-claims or ordinary procedure, by its class code alone", () => {
    assert.deepEqual(
      candidateOf({
        numero_processo: A,
        siglaTribunal: "tjsp",
        codigoClasse: 436,
        link: "https://eproc1g.tjsp.jus.br/x",
      }),
      { cnj: A, court: "TJSP", kind: "juizado", system: "eproc" },
    );
    assert.equal(
      candidateOf({ numero_processo: A, siglaTribunal: "TJSP", codigoClasse: "7", link: "https://esaj.tjsp.jus.br/x" })
        ?.kind,
      "comum",
    );
    // Another class, a number that is not one, or no link to a system: not a lawsuit of the sample.
    assert.equal(
      candidateOf({ numero_processo: A, siglaTribunal: "TJSP", codigoClasse: 283, link: "https://esaj.tjsp.jus.br" }),
      null,
    );
    assert.equal(
      candidateOf({ numero_processo: "123", siglaTribunal: "TJSP", codigoClasse: 7, link: "https://esaj.tjsp.jus.br" }),
      null,
    );
    assert.equal(candidateOf({ numero_processo: A, siglaTribunal: "TJSP", codigoClasse: 7, link: null }), null);
  });

  it("takes each court's lawsuits of each kind a system at a time, each lawsuit once", () => {
    const of = (cnj: string, system: SampleCandidate["system"], court = "TJSP"): SampleCandidate => ({
      cnj,
      court,
      kind: "comum",
      system,
    });
    const chosen = chooseSample(
      [of(A, "eproc"), of(B, "eproc"), of(B, "eproc"), of(C, "eproc"), of(D, "esaj"), of(E, "pje", "TJRJ")],
      2,
    );
    assert.deepEqual(
      chosen.map((one) => one.cnj),
      [A, D, E],
    );
    assert.equal(chooseSample([of(A, "eproc"), of(B, "eproc"), of(C, "eproc")], 5).length, 3);
    assert.equal(chooseSample([of(A, "eproc")], 0).length, 0);
  });

  it("says when a court has its share of both kinds", () => {
    const one = (cnj: string, kind: SampleCandidate["kind"]): SampleCandidate => ({
      cnj,
      court: "TJRJ",
      kind,
      system: "pje",
    });
    assert.equal(sampleFull([one(E, "juizado"), one(F, "comum")], "TJRJ", 1), true);
    assert.equal(sampleFull([one(E, "juizado"), one(F, "juizado")], "TJRJ", 1), false);
    assert.equal(sampleFull([one(E, "juizado"), one(F, "comum")], "TJSP", 1), false);
  });
});
