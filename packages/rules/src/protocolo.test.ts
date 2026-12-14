import assert from "node:assert/strict";
import test from "node:test";

import { holdOf, mayBeAtCourt, packageWord, type HoldInput } from "./protocolo.ts";

const clear: HoldInput = {
  builtFor: "abc",
  lawsuitNow: "abc",
  pieceIssued: true,
  powersMissing: 0,
  signers: 1,
  caseHolds: false,
  filesToSign: 0,
  contactMissing: false,
  classConfirmed: null,
  problems: 0,
  submissions: [],
};

test("a package with nothing holding it is ready to file", () => {
  assert.deepEqual(holdOf(clear), []);
  assert.equal(packageWord(true, holdOf(clear)), "ready");
  assert.equal(packageWord(false, holdOf(clear)), "building");
});

test("each fact that holds it is named, in the order a person resolves them", () => {
  const rows: [Partial<HoldInput>, string][] = [
    [{ pieceIssued: false }, "piece_not_issued"],
    [{ powersMissing: 1 }, "power_missing"],
    [{ signers: 0 }, "no_signer"],
    [{ caseHolds: true }, "case_holds"],
    [{ lawsuitNow: "def" }, "lawsuit_changed"],
    [{ classConfirmed: false }, "class_unconfirmed"],
    [{ contactMissing: true }, "contact_missing"],
    [{ problems: 2 }, "package_problem"],
    [{ filesToSign: 3 }, "files_to_sign"],
  ];
  for (const [change, code] of rows) assert.deepEqual(holdOf({ ...clear, ...change }), [code], code);
  assert.deepEqual(holdOf({ ...clear, classConfirmed: true }), []);
  assert.deepEqual(holdOf({ ...clear, pieceIssued: false, signers: 0 }), ["piece_not_issued", "no_signer"]);
});

test("a package that may be at the court is never ready, whatever else", () => {
  for (const state of ["sending", "unknown", "filed"] as const) {
    assert.equal(mayBeAtCourt([{ state }]), true, state);
    assert.deepEqual(holdOf({ ...clear, submissions: [{ state }] }), ["may_be_at_court"]);
    assert.equal(packageWord(true, holdOf({ ...clear, submissions: [{ state }] })), "held");
  }
  for (const state of ["reserved", "refused", "failed", "unavailable", "released"] as const) {
    assert.equal(mayBeAtCourt([{ state }]), false, state);
  }
});
