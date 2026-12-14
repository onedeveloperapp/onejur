import assert from "node:assert/strict";
import test from "node:test";

import {
  certificateExpiry,
  contactOfAnswer,
  foldName,
  holdOf,
  lostFilingNumber,
  mayBeAtCourt,
  packageWord,
  stationChecks,
  type DjenSeen,
  type HoldInput,
} from "./protocolo.ts";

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

const seenOf = (cnj: string, names: [string, "active" | "passive"][], day = "2099-03-10"): DjenSeen => ({
  court: "TJGO",
  cnj,
  availableOn: day,
  parties: names.map(([name, side]) => ({ name, side })),
});

test("a lost filing takes the one number that names its claimants and its opponent", () => {
  const lost = {
    court: "TJGO",
    sentOn: "2099-03-09",
    claimants: ["Maria da Silva Teste"],
    opponent: "Empresa Ré de Teste Ltda",
    known: [],
  };
  const right = seenOf("00000018820998090001", [
    ["MARIA DA SILVA TESTE", "active"],
    ["EMPRESA RE DE TESTE LTDA", "passive"],
  ]);
  assert.equal(lostFilingNumber(lost, [right]), "00000018820998090001");
  assert.equal(foldName("Empresa Ré  de Teste-Ltda"), "EMPRESA RE DE TESTE LTDA");
});

test("with two candidates, an older day, another court or a known number, nothing is taken", () => {
  const lost = { court: "TJGO", sentOn: "2099-03-09", claimants: ["Maria da Silva Teste"], opponent: null, known: [] };
  const a = seenOf("00000018820998090001", [["Maria da Silva Teste", "active"]]);
  const b = seenOf("00000027720998090001", [["Maria da Silva Teste", "active"]]);
  assert.equal(lostFilingNumber(lost, [a, b]), null);
  assert.equal(
    lostFilingNumber(lost, [seenOf("00000018820998090001", [["Maria da Silva Teste", "active"]], "2099-03-01")]),
    null,
  );
  assert.equal(lostFilingNumber({ ...lost, court: "TJSP" }, [a]), null);
  assert.equal(lostFilingNumber({ ...lost, known: [a.cnj] }, [a]), null);
  assert.equal(lostFilingNumber(lost, [seenOf(a.cnj, [["Outra Pessoa Teste", "active"]])]), null);
});

test("a system not approved and a case of an area with no opposing party hold the package", () => {
  assert.deepEqual(holdOf({ ...clear, systemApproved: false }), ["system_unapproved"]);
  assert.deepEqual(holdOf({ ...clear, classConfirmed: true, opponentMissing: true }), ["opponent_missing"]);
  assert.deepEqual(holdOf({ ...clear, systemApproved: true, opponentMissing: false }), []);
});

test("a certificate's validity and the checks of each system's station", () => {
  assert.equal(certificateExpiry(null, "2099-01-01"), "unknown");
  assert.equal(certificateExpiry("2098-12-31", "2099-01-01"), "expired");
  assert.equal(certificateExpiry("2099-01-20", "2099-01-01"), "soon");
  assert.equal(certificateExpiry("2099-06-01", "2099-01-01"), "ok");
  assert.deepEqual(stationChecks("projudi"), ["access", "signer", "validity"]);
  assert.deepEqual(stationChecks("pje"), ["access", "signer", "validity", "authenticator"]);
});

test("contato-v1 reads the e-mail and the mobile a client wrote, and nothing it cannot be sure of", () => {
  assert.deepEqual(contactOfAnswer("Meu e-mail é Maria.Teste@Exemplo.com.br e o celular (62) 99999-0000."), {
    email: "maria.teste@exemplo.com.br",
    phone: "5562999990000",
  });
  assert.deepEqual(contactOfAnswer("+55 62 99876-5432"), { email: null, phone: "5562998765432" });
  assert.deepEqual(contactOfAnswer("fixo (62) 3212-3456, celular 62 9 9876 5432"), {
    email: null,
    phone: "5562998765432",
  });
  assert.deepEqual(contactOfAnswer("só tenho o fixo 62 3212-3456"), { email: null, phone: null });
  assert.deepEqual(contactOfAnswer("não tenho e-mail"), { email: null, phone: null });
  assert.deepEqual(contactOfAnswer("ana@exemplo.com"), { email: "ana@exemplo.com", phone: null });
  assert.deepEqual(contactOfAnswer("CPF 123.456.789-09"), { email: null, phone: null });
  assert.deepEqual(contactOfAnswer("CPF 119.876.543-21"), { email: null, phone: null });
});
