import assert from "node:assert/strict";
import test from "node:test";

import {
  courtServes,
  courtTakesKind,
  justiceOfArea,
  kindsOfCourt,
  proposeAreaLawsuit,
  statesOfCourt,
} from "./courts.ts";

test("a labour court takes the common procedure alone; the state's and the federal ones take both", () => {
  assert.deepEqual(kindsOfCourt("trabalho"), ["comum"]);
  assert.deepEqual(kindsOfCourt("federal"), ["juizado", "comum"]);
  assert.deepEqual(kindsOfCourt("estadual"), ["juizado", "comum"]);
  assert.deepEqual(kindsOfCourt(null), ["juizado", "comum"]);
  assert.equal(courtTakesKind("trabalho", "juizado"), false);
  assert.equal(courtTakesKind("federal", "juizado"), true);
});

test("a regional court serves every state of its region, a state's court its one state", () => {
  const trf1 = { uf: null, ufs: ["DF", "GO", "BA"] };
  assert.equal(courtServes(trf1, "GO"), true);
  assert.equal(courtServes(trf1, "SP"), false);
  assert.equal(courtServes({ uf: "GO", ufs: ["GO"] }, "GO"), true);
  assert.equal(courtServes({ uf: "GO" }, "GO"), true);
  assert.deepEqual(statesOfCourt({ uf: null, ufs: null }), []);
});

test("labour goes to the labour courts, social security to the federal ones, the rest to the state's", () => {
  assert.equal(justiceOfArea("trabalhista"), "trabalho");
  assert.equal(justiceOfArea("previdenciario"), "federal");
  assert.equal(justiceOfArea("familia"), "estadual");
  assert.equal(justiceOfArea(null), "estadual");
});

test("OneJur proposes an area's lawsuit at its justice's court of the state, a labour one where the work was done", () => {
  const courts = [
    { acronym: "TJGO", justice: "estadual" as const, uf: "GO", ufs: ["GO"] },
    { acronym: "TRT18", justice: "trabalho" as const, uf: null, ufs: ["GO"] },
    { acronym: "TRT10", justice: "trabalho" as const, uf: null, ufs: ["DF", "TO"] },
    { acronym: "TRF1", justice: "federal" as const, uf: null, ufs: ["DF", "GO"] },
  ];
  const home = { city: "Goiânia", uf: "GO" };
  assert.deepEqual(proposeAreaLawsuit({ area: "trabalhista", home, facts: { city: "Brasília", uf: "DF" }, courts }), {
    court: "TRT10",
    kind: "comum",
    basis: "event_place",
    city: "Brasília",
    reason: "Onde o trabalho foi prestado (CLT, art. 651)",
  });
  assert.equal(proposeAreaLawsuit({ area: "trabalhista", home, facts: null, courts })?.court, "TRT18");
  assert.deepEqual(proposeAreaLawsuit({ area: "previdenciario", home, facts: null, courts }), {
    court: "TRF1",
    kind: "juizado",
    basis: "domicile",
    city: "Goiânia",
    reason: null,
  });
  assert.equal(proposeAreaLawsuit({ area: "familia", home, facts: null, courts })?.kind, "comum");
  assert.equal(proposeAreaLawsuit({ area: "consumidor", home, facts: null, courts })?.kind, "juizado");
  assert.equal(proposeAreaLawsuit({ area: "familia", home: { city: null, uf: null }, facts: null, courts }), null);
  assert.equal(proposeAreaLawsuit({ area: "familia", home: { city: "Recife", uf: "PE" }, facts: null, courts }), null);
});
