import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  formatCep,
  formatMobileBrInput,
  formatOab,
  formatPhoneBr,
  formatWhatsapp,
  isValidCep,
  isValidCnpj,
  isValidCpf,
  normalizeMobileBr,
  onlyDigits,
} from "./index.ts";

// The CPFs every manual uses as an example, never a real person's.
describe("the documents", () => {
  it("checks a CPF by its digits and refuses a repeated digit", () => {
    assert.equal(isValidCpf("529.982.247-25"), true);
    assert.equal(isValidCpf("123.456.789-09"), true);
    assert.equal(isValidCpf("529.982.247-24"), false);
    assert.equal(isValidCpf("111.111.111-11"), false);
  });
  it("checks a CNPJ by its digits", () => {
    assert.equal(isValidCnpj("11.222.333/0001-81"), true);
    assert.equal(isValidCnpj("11.222.333/0001-80"), false);
  });
});

describe("the phones", () => {
  it("writes a number as it is typed, partial or whole", () => {
    assert.equal(formatPhoneBr("62"), "62");
    assert.equal(formatPhoneBr("629987"), "(62) 9987");
    assert.equal(formatPhoneBr("62998765432"), "(62) 99876-5432");
    assert.equal(formatPhoneBr("6232123456"), "(62) 3212-3456");
  });
  it("takes a pasted WhatsApp number with its 55 and a trunk zero", () => {
    assert.deepEqual(normalizeMobileBr("+55 62 99876-5432"), { ok: true, digits: "62998765432" });
    assert.deepEqual(normalizeMobileBr("062998765432"), { ok: true, digits: "62998765432" });
    assert.equal(formatMobileBrInput("+55 62 99876-5432"), "(62) 99876-5432");
  });
  it("says why a number is not a mobile", () => {
    assert.deepEqual(normalizeMobileBr(""), { ok: false, reason: "empty" });
    assert.deepEqual(normalizeMobileBr("6298765432"), { ok: false, reason: "short" });
    assert.deepEqual(normalizeMobileBr("6232123456"), { ok: false, reason: "landline" });
    assert.deepEqual(normalizeMobileBr("62898765432"), { ok: false, reason: "invalid" });
  });
  it("writes the WhatsApp the database keeps for a screen", () => {
    assert.equal(formatWhatsapp("5562998765432"), "(62) 99876-5432");
  });
});

describe("the CEP and the registration at the bar", () => {
  it("keeps the digits of a CEP and writes it with its dash", () => {
    assert.equal(onlyDigits("74.000-000"), "74000000");
    assert.equal(isValidCep("74000-000"), true);
    assert.equal(isValidCep("7400"), false);
    assert.equal(formatCep("74000000"), "74000-000");
    assert.equal(formatCep("7400"), "7400");
  });
  it("writes a registration as the bar does", () => {
    assert.equal(formatOab({ uf: "GO", number: "12345" }), "OAB/GO 12.345");
    assert.equal(formatOab({ uf: "SP", number: "123456A" }), "OAB/SP 123.456-A");
    assert.equal(formatOab({ uf: "DF", number: "987" }), "OAB/DF 987");
  });
});
