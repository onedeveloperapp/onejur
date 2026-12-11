import assert from "node:assert/strict";
import test from "node:test";

import { composeCnj, formatCnj } from "./cnj.ts";
import {
  costReadingOf,
  dayOf,
  documentReadingOf,
  READ_PERSON_FIELDS,
  readFieldsOf,
  readingBriefing,
  readingOf,
  READING_TASK,
  READINGS,
  readItems,
  receiptReadingOf,
  firmPaperReadingOf,
} from "./reading.ts";

const TODAY = "2026-12-11";

// Invented people only: CPFs every manual uses as an example, lawsuits of the year 2099.
const identity = {
  confere_tipo: "sim",
  tipo_identificado: "RG",
  legivel: true,
  nome_no_documento: "MARIA DA SILVA",
  dados_lidos: {
    nome_completo: "  Maria   da Silva ",
    cpf: "529.982.247-25",
    data_nascimento: "1990-04-30",
    nacionalidade: "Brasileira",
    cep: "",
    logradouro: "",
    numero: "",
    complemento: "",
    bairro: "",
    cidade: "",
    uf: "",
  },
  trechos: [],
  observacoes: "Documento inteiro — legível!",
};

test("a day is a day of the calendar, from 1900 on, never after the bound given", () => {
  assert.equal(dayOf("2026-02-28", TODAY), "2026-02-28");
  assert.equal(dayOf("2024-02-29", TODAY), "2024-02-29");
  assert.equal(dayOf("2026-02-29", TODAY), "");
  assert.equal(dayOf("2026-13-01", TODAY), "");
  assert.equal(dayOf("1899-12-31", TODAY), "");
  assert.equal(dayOf("2026-12-12", TODAY), "");
  assert.equal(dayOf("2026-12-12", null), "2026-12-12");
  assert.equal(dayOf("30/04/1990", TODAY), "");
  assert.equal(dayOf(19900430, TODAY), "");
});

test("an identity gives the person's name, CPF, birth and nationality, each marked as read", () => {
  const reading = documentReadingOf(identity, TODAY);
  assert.equal(reading.matches, true);
  assert.equal(reading.legible, true);
  assert.equal(reading.identified, "RG");
  assert.equal(reading.nameOnDocument, "MARIA DA SILVA");
  assert.deepEqual(reading.person.values, {
    full_name: "Maria da Silva",
    cpf: "52998224725",
    birth_date: "1990-04-30",
    nationality: "brasileira",
  });
  assert.deepEqual(reading.person.read, ["full_name", "cpf", "birth_date", "nationality"]);
  // The note keeps the rules of writing.
  assert.equal(reading.note, "Documento inteiro, legível.");
});

test("what does not pass the form's checks is left out, for the person to write", () => {
  const reading = documentReadingOf(
    {
      ...identity,
      dados_lidos: {
        ...identity.dados_lidos,
        nome_completo: "M.",
        cpf: "529.982.247-24",
        data_nascimento: "2030-01-01",
        nacionalidade: "BR-1",
      },
    },
    TODAY,
  );
  assert.deepEqual(reading.person.values, {});
  assert.deepEqual(reading.person.read, []);
  // A day of issue taken for the birth, if it is after today, is no birth.
  assert.equal(
    documentReadingOf({ dados_lidos: { data_nascimento: "2026-12-12" } }, TODAY).person.values.birth_date,
    undefined,
  );
});

test("an address is read whole or not at all, and only with a state that is a state", () => {
  const address = {
    confere_tipo: "sim",
    legivel: true,
    tipo_identificado: "conta de luz",
    dados_lidos: {
      cep: "74000-000",
      logradouro: "Rua das Flores",
      numero: "10",
      complemento: "",
      bairro: "Centro",
      cidade: "Goiânia",
      uf: "go",
    },
  };
  assert.deepEqual(documentReadingOf(address, TODAY).person.values, {
    postal_code: "74000000",
    street: "Rua das Flores",
    address_number: "10",
    district: "Centro",
    city: "Goiânia",
    uf: "GO",
  });
  for (const missing of ["cep", "logradouro", "cidade"]) {
    const partial = { ...address, dados_lidos: { ...address.dados_lidos, [missing]: "" } };
    assert.deepEqual(documentReadingOf(partial, TODAY).person.values, {}, missing);
  }
  assert.deepEqual(
    documentReadingOf({ ...address, dados_lidos: { ...address.dados_lidos, uf: "XX" } }, TODAY).person.values,
    {},
  );
});

test("an answer of the wrong shape reads as nothing read, never as a failure", () => {
  for (const nothing of [null, undefined, "texto", 42, [], { dados_lidos: "x" }]) {
    const reading = documentReadingOf(nothing, TODAY);
    assert.equal(reading.matches, false);
    assert.equal(reading.legible, false);
    assert.deepEqual(reading.person, { values: {}, read: [] });
  }
});

test("a receipt's number is taken only when its check digits hold, and said when they do not", () => {
  const digits = composeCnj({ sequence: 4567, year: 2099, court: "09", origin: 51 });
  const good = receiptReadingOf(
    {
      confere_tipo: "sim",
      legivel: true,
      numero_processo: digits,
      data_protocolo: "2026-12-10",
      tribunal: "tjgo",
      sistema: "Projudi",
      orgao: "1º Juizado Especial Cível",
      classe: "Procedimento do Juizado Especial Cível",
      observacoes: "",
    },
    TODAY,
  );
  assert.equal(good.cnj, formatCnj(digits));
  assert.equal(good.cnjRead, "");
  assert.equal(good.filedOn, "2026-12-10");
  assert.equal(good.court, "TJGO");

  const wrong = `${digits.slice(0, 19)}${(Number(digits[19]) + 1) % 10}`;
  const bad = receiptReadingOf({ numero_processo: wrong, data_protocolo: "2026-12-12" }, TODAY);
  assert.equal(bad.cnj, "");
  assert.equal(bad.cnjRead, wrong);
  // A day still to come is no day of filing.
  assert.equal(bad.filedOn, "");
});

test("a cost is read in cents, with a day that is not to come and a description of words", () => {
  const cost = costReadingOf(
    {
      tipo: "guia_custas",
      legivel: true,
      descricao: "Custas iniciais",
      valor_centavos: 123456.7,
      data: "2026-12-01",
      observacoes: "Não mostra o pagamento!",
    },
    TODAY,
  );
  assert.deepEqual(cost, {
    isCost: true,
    legible: true,
    description: "Custas iniciais",
    cents: 123456,
    spentOn: "2026-12-01",
    note: "Não mostra o pagamento.",
  });
  const other = costReadingOf({ tipo: "outro", descricao: "x", valor_centavos: -5, data: "2027-01-01" }, TODAY);
  assert.deepEqual([other.isCost, other.description, other.cents, other.spentOn], [false, "", 0, ""]);
  assert.equal(costReadingOf({ valor_centavos: 10 ** 13 }, TODAY).cents, 0);
});

test("each kind of reading has its task and its briefing, and is read by its own reader", () => {
  for (const reading of READINGS) {
    assert.ok(READING_TASK[reading]);
    assert.match(readingBriefing(reading), /^Tipo de documento que foi dito: .+\./);
  }
  assert.equal("cnj" in readingOf("filing_receipt", {}, TODAY), true);
  assert.equal("cents" in readingOf("case_cost", {}, TODAY), true);
  assert.equal("person" in readingOf("identity", identity, TODAY), true);
});

test("the marks of what was read keep the document and its kind, never a value", () => {
  const marks = readFieldsOf({
    full_name: { document: "d1", kind: "identity" },
    cpf: { document: "d1", kind: "identity", value: "52998224725" },
    city: { document: "d2", kind: "address_proof" },
    phone: { document: "d3", kind: "identity" },
    uf: "GO",
  });
  assert.deepEqual(marks, {
    full_name: { document: "d1", kind: "identity" },
    cpf: { document: "d1", kind: "identity" },
    city: { document: "d2", kind: "address_proof" },
  });
  assert.deepEqual(readItems(marks), ["full_name", "cpf", "address"]);
  assert.deepEqual(readFieldsOf(null), {});
  assert.deepEqual(readFieldsOf([]), {});
  assert.equal(READ_PERSON_FIELDS.length, 11);
});

test("a paper of the firm gives only what passes the form's checks, and what its words write", () => {
  const raw = {
    do_escritorio: "sim",
    tipo_identificado: "procuração",
    legivel: true,
    dados_do_escritorio: {
      cep: "74.000-000",
      logradouro: "Rua Um",
      numero: "10",
      complemento: "sala 2",
      bairro: "Centro",
      cidade: "Goiânia",
      uf: "go",
      email: "Contato@Exemplo.Test",
      telefone: "+55 (62) 3000-0001",
      oab_sociedade_uf: "GO",
      oab_sociedade_numero: "01.234",
      cnpj: "11.222.333/0001-81",
    },
    observacoes: "Endereço no rodapé – confira!",
  };
  const read = firmPaperReadingOf(raw);
  assert.equal(read.matches, true);
  assert.equal(read.note, "Endereço no rodapé, confira.");
  assert.deepEqual(read.office, {
    postal_code: "74000000",
    street: "Rua Um",
    address_number: "10",
    complement: "sala 2",
    district: "Centro",
    city: "Goiânia",
    uf: "GO",
    email: "contato@exemplo.test",
    phone: "6230000001",
    society_uf: "GO",
    society_number: "1234",
    cnpj: "11222333000181",
  });
  // With the paper's own words, what they do not write is left out.
  const checked = firmPaperReadingOf(raw, "Rua Um, 10, Goiânia. Contato: contato@exemplo.test. CEP 74.000-000");
  assert.equal(checked.office.postal_code, "74000000");
  assert.equal(checked.office.email, "contato@exemplo.test");
  assert.equal(checked.office.phone, undefined);
  assert.equal(checked.office.cnpj, undefined);
  // An address with no city is no address; a CNPJ whose digits do not check is none.
  const poor = firmPaperReadingOf({
    ...raw,
    dados_do_escritorio: { ...raw.dados_do_escritorio, cidade: "", cnpj: "11.222.333/0001-80" },
  });
  assert.equal(poor.office.street, undefined);
  assert.equal(poor.office.cnpj, undefined);
  assert.deepEqual(firmPaperReadingOf(null).office, {});
});
