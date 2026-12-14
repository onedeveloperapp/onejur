import assert from "node:assert/strict";
import test from "node:test";

import {
  ageOn,
  assignSigners,
  cityKey,
  decideForum,
  districtKey,
  forumOfDistrict,
  isMinorOn,
  planCase,
  planProceedings,
  smallClaimsCeilingCents,
  type CaseClaimant,
  type ForumInput,
} from "./processo.ts";

// Every person here is invented; the places and courts are public reference data.
const GOIANIA = { city: "Goiânia", uf: "GO" };
const GUARULHOS = { city: "Guarulhos", uf: "SP" };
const BRASILIA = { city: "Brasília", uf: "DF" };

const forum = (overrides: Partial<ForumInput>): ForumInput => ({
  basis: "domicile",
  domicile: GOIANIA,
  chosen: null,
  linked: null,
  reason: null,
  ...overrides,
});

test("age in full years, and under 18 is a minor", () => {
  assert.equal(ageOn("2008-12-14", "2026-12-13"), 17);
  assert.equal(ageOn("2008-12-13", "2026-12-13"), 18);
  assert.equal(isMinorOn("2008-12-14", "2026-12-13"), true);
  assert.equal(isMinorOn(null, "2026-12-13"), null);
  assert.equal(ageOn("2026-02-30", "2026-12-13"), null);
});

test("the forum is the claimant's domicile by default", () => {
  assert.deepEqual(decideForum(forum({})), { ok: true, basis: "domicile", place: GOIANIA, rule: "foro-v2" });
  assert.equal((decideForum(forum({ domicile: null })) as { code: string }).code, "domicile_unknown");
});

test("another forum needs a reason, and a link to the facts where a module knows them", () => {
  assert.equal(
    (decideForum(forum({ basis: "other", chosen: BRASILIA, reason: "curto" })) as { code: string }).code,
    "reason_required",
  );
  assert.equal(
    decideForum(forum({ basis: "defendant_seat", chosen: BRASILIA, reason: "Sede da ré em Brasília." })).ok,
    true,
  );
  const linked = [GOIANIA, GUARULHOS];
  assert.equal(
    (
      decideForum(forum({ basis: "event_place", chosen: BRASILIA, reason: "Onde aconteceu.", linked })) as {
        code: string;
      }
    ).code,
    "not_linked",
  );
  assert.equal(
    decideForum(
      forum({ basis: "event_place", chosen: { city: "GUARULHOS", uf: "sp" }, reason: "Onde aconteceu.", linked }),
    ).ok,
    true,
  );
  assert.equal(cityKey("São  Paulo"), cityKey("sao paulo"));
});

test("inside a comarca, the place of the court by the neighbourhood, never guessed", () => {
  const areas = [
    { district: "Jardim Botânico", forum: "Lagoa" },
    { district: "Cidade Nova", forum: "Centro" },
    { district: "Cidade Nova", forum: "Tijuca" },
  ];
  assert.equal(forumOfDistrict(areas, " jd. botanico "), "Lagoa");
  assert.equal(forumOfDistrict(areas, "Cidade Nova"), null);
  assert.equal(forumOfDistrict(areas, "Copacabana"), null);
  assert.equal(districtKey("Sta. Teresa"), "santa teresa");
});

test("a family with a minor goes to the civil court together, unless a lawyer chose to split it", () => {
  const ceiling = smallClaimsCeilingCents(162_100, 40);
  assert.equal(ceiling, 6_484_000);
  const claimants = [
    { partyId: "mae", minor: false, claimCents: 1_000_000 },
    { partyId: "pai", minor: false, claimCents: null },
    { partyId: "filho", minor: true, claimCents: 1_000_000 },
  ];
  const together = planProceedings({ ceilingCents: ceiling, claimants });
  assert.equal(together.family, "together");
  assert.deepEqual(
    together.proceedings.map((p) => [p.kind, p.partyIds]),
    [["comum", ["mae", "pai", "filho"]]],
  );
  const split = planProceedings({ ceilingCents: ceiling, claimants, familyChoice: "split" });
  assert.deepEqual(
    split.proceedings.map((p) => [p.kind, p.partyIds]),
    [
      ["juizado", ["mae", "pai"]],
      ["comum", ["filho"]],
    ],
  );
  assert.deepEqual(split.claimUnknown, ["pai"]);
});

test("the ceiling is counted for each claimant, and an adult above it goes to the civil court alone", () => {
  const ceiling = smallClaimsCeilingCents(162_100, 40);
  const plan = planProceedings({
    ceilingCents: ceiling,
    claimants: [
      { partyId: "a", minor: false, claimCents: 4_000_000 },
      { partyId: "b", minor: false, claimCents: 7_000_000 },
    ],
  });
  assert.deepEqual(
    plan.proceedings.map((p) => [p.kind, p.partyIds]),
    [
      ["juizado", ["a"]],
      ["comum", ["b"]],
    ],
  );
  assert.equal(plan.proceedings[1]!.reasons.b, "above_ceiling");
});

test("a case's plan: the forum at home, the state court, the comarca by the court's table, priority at sixty", () => {
  const claimants: CaseClaimant[] = [
    { partyId: "joana", birthDate: "1960-05-01", city: "Anápolis", uf: "GO", claimCents: null },
    { partyId: "pedro", birthDate: "1990-01-01", city: "Anápolis", uf: "GO", claimCents: null },
  ];
  const courts = [
    { acronym: "TJGO", uf: "GO" },
    { acronym: "TJSP", uf: "SP" },
  ];
  const comarcas = [{ court: "TJGO", comarca: "Anápolis", municipality: "Anápolis" }];
  const plan = planCase({
    claimants,
    day: "2026-12-13",
    minimumWageCents: 162_100,
    ceilingInMinimumWages: 40,
    courts,
    comarcas,
  });
  assert.equal(plan.lawsuits.length, 1);
  const [lawsuit] = plan.lawsuits;
  assert.deepEqual(
    {
      kind: lawsuit!.kind,
      court: lawsuit!.court,
      comarca: lawsuit!.comarca,
      forum: lawsuit!.forum,
      toCheck: lawsuit!.toCheck,
    },
    {
      kind: "juizado",
      court: "TJGO",
      comarca: "Anápolis",
      forum: { basis: "domicile", city: "Anápolis", uf: "GO" },
      toCheck: [],
    },
  );
  assert.deepEqual(
    lawsuit!.claimants.map((c) => [c.partyId, c.priority]),
    [
      ["joana", true],
      ["pedro", false],
    ],
  );

  const elsewhere = planCase({
    claimants: [{ partyId: "ana", birthDate: null, city: "Campinas", uf: "SP", claimCents: null }],
    day: "2026-12-13",
    minimumWageCents: 162_100,
    ceilingInMinimumWages: 40,
    courts,
    comarcas,
  });
  assert.deepEqual(elsewhere.lawsuits[0]!.toCheck, ["birth_unknown", "comarca_unknown"]);
  assert.equal(elsewhere.lawsuits[0]!.court, "TJSP");
  const homeless = planCase({
    claimants: [{ partyId: "ana", birthDate: "1990-01-01", city: null, uf: null, claimCents: null }],
    day: "2026-12-13",
    minimumWageCents: 162_100,
    ceilingInMinimumWages: 40,
    courts,
    comarcas,
  });
  assert.deepEqual([homeless.lawsuits[0]!.court, homeless.lawsuits[0]!.toCheck], [null, ["domicile_unknown"]]);
});

test("who signs each lawsuit of a plan: the registered in the state, else who still fits the five causes", () => {
  const lawsuit = (court: string) => ({
    kind: "juizado" as const,
    court,
    comarca: null,
    forum: null,
    claimants: [],
    toCheck: [],
  });
  const plan = {
    lawsuits: [lawsuit("TJGO"), lawsuit("TJSP"), lawsuit("TJSP")],
    family: "single" as const,
    ceilingCents: 1,
    rule: "processo-planejado-v1" as const,
  };
  const courts = [
    { acronym: "TJGO", uf: "GO" },
    { acronym: "TJSP", uf: "SP" },
  ];
  const signed = assignSigners(plan, courts, [
    { id: "ana", ufs: ["GO"], causes: { SP: 4 } },
    { id: "bia", ufs: ["GO"], causes: { SP: 5 } },
  ]);
  assert.deepEqual(signed.lawsuits[0]?.signers, ["ana", "bia"]);
  assert.equal(signed.lawsuits[0]?.signerKind, "registered");
  // Ana has four causes in SP: the first lawsuit there is her fifth, the second would be her sixth and nobody fits.
  assert.deepEqual(
    [signed.lawsuits[1]?.signers, signed.lawsuits[1]?.signerKind, signed.lawsuits[1]?.signerCount],
    [["ana"], "occasional", 5],
  );
  assert.deepEqual([signed.lawsuits[2]?.signers, signed.lawsuits[2]?.signerKind], [[], "none"]);
  assert.deepEqual(signed.lawsuits[2]?.toCheck, ["no_signer"]);
});
