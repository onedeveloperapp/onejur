import assert from "node:assert/strict";
import test from "node:test";

import {
  countCausesByState,
  OCCASIONAL_CAUSES_PER_YEAR,
  oneMoreNeedsSupplementary,
  signersForState,
  STATE_COUNT_RULE_VERSION,
  statesWithoutRegistration,
} from "./state-count.ts";

test("five causes a year in a state stay occasional; the sixth is habitual without a registration", () => {
  assert.equal(OCCASIONAL_CAUSES_PER_YEAR, 5);
  const causes = Array.from({ length: 6 }, () => ({ uf: "sp", year: 2099 }));
  const counted = countCausesByState({
    registeredUfs: ["GO"],
    causes: [...causes, { uf: "SP", year: 2098 }],
    year: 2099,
  });
  assert.equal(counted.rule, STATE_COUNT_RULE_VERSION);
  assert.deepEqual(counted.states, [
    { uf: "SP", count: 6, registered: false, habitual: true, needsSupplementary: true, remaining: 0 },
  ]);
  const five = countCausesByState({ registeredUfs: [], causes: causes.slice(1), year: 2099 }).states[0];
  assert.equal(five?.needsSupplementary, false);
  assert.equal(oneMoreNeedsSupplementary(five, "SP", []), true);
  assert.equal(oneMoreNeedsSupplementary(five, "SP", ["sp"]), false);
});

test("who signs: the registered ones in the state, else the first who still fits, else nobody", () => {
  const signers = [
    { id: "ana", registeredUfs: ["GO"] },
    { id: "bia", registeredUfs: ["GO", "DF"] },
    { id: "caio", registeredUfs: [] },
  ];
  // Registered in the state: every one of them, whatever their count.
  assert.deepEqual(signersForState({ uf: "go", signers, causes: { ana: 40 } }), {
    kind: "registered",
    ids: ["ana", "bia"],
  });
  // Nobody registered there: the first who stays within five (counting the plan's own lawsuits).
  assert.deepEqual(signersForState({ uf: "SP", signers, causes: { ana: 5, bia: 4 } }), {
    kind: "occasional",
    ids: ["bia"],
    count: 5,
  });
  assert.deepEqual(signersForState({ uf: "SP", signers, causes: {} }), { kind: "occasional", ids: ["ana"], count: 1 });
  // Everybody would cross the line: the case waits, with the reason.
  assert.deepEqual(signersForState({ uf: "SP", signers, causes: { ana: 5, bia: 7 } }), {
    kind: "none",
    reason: "all_habitual",
  });
  // A signer with no registration anywhere never signs.
  assert.deepEqual(signersForState({ uf: "SP", signers: [signers[2]!], causes: {} }), {
    kind: "none",
    reason: "no_signers",
  });
});

test("the states a firm works in where none of its lawyers is registered, each once, in the order given", () => {
  assert.deepEqual(
    statesWithoutRegistration({ states: ["GO", "rj", "SP", "RJ", " df "], registeredUfs: ["go", "DF"] }),
    ["RJ", "SP"],
  );
  assert.deepEqual(statesWithoutRegistration({ states: ["GO"], registeredUfs: ["GO"] }), []);
  assert.deepEqual(statesWithoutRegistration({ states: ["MG"], registeredUfs: [] }), ["MG"]);
});
