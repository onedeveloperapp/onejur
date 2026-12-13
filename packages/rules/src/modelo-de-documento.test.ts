import assert from "node:assert/strict";
import test from "node:test";

import {
  composeModel,
  firmRecordTexts,
  firmTextsOf,
  markingBriefing,
  markingOutcome,
  maskIdentifiers,
  modelChecks,
  officeOf,
  saveGate,
  type FirmRecord,
} from "./modelo-de-documento.ts";

const PARAGRAPHS = [
  "PROCURAÇÃO",
  "OUTORGANTE: Joana Exemplo da Silva, brasileira, CPF 123.456.789-09, residente em Goiânia.",
  "OUTORGADOS: Prado Antunes Advocacia, CNPJ 11.222.333/0001-81, OAB/GO 1234.",
  "Poderes para o foro em geral, com a cláusula ad judicia.",
  "Goiânia, 3 de março de 2026.",
];

const answer = (over: Record<string, unknown> = {}) => ({
  documento: "procuracao",
  tipo_de_peca: "nenhum",
  problema: "todos",
  o_que_e: "uma procuração",
  faltas: [],
  perguntas: [],
  tipo_de_processo: "ambos",
  nome: "Procuração do escritório",
  trocas: [
    { de: 5, ate: 5, motivo: "a data", texto: "[[LOCAL_DATA]]", trechos: [] },
    { de: 2, ate: 2, motivo: "o cliente", texto: "OUTORGANTE: [[OUTORGANTE]].", trechos: [] },
  ],
  paragrafos_do_escritorio: [3],
  dados_do_escritorio: {
    sociedade: "Prado Antunes Advocacia",
    cnpj: "11.222.333/0001-81",
    registro_da_sociedade: "OAB/GO 1234",
    advogados: [],
    endereco: {},
  },
  pessoas: ["Joana Exemplo da Silva", "Joana"],
  observacoes: [],
  ...over,
});

const base = { paragraphs: PARAGRAPHS, expected: null, lastRound: false };

test("another document, one of another kind, or one missing what its kind needs is refused with why", () => {
  assert.deepEqual(markingOutcome(answer({ documento: "outro", o_que_e: "um boleto" }), base), {
    kind: "refused",
    refusal: { code: "other_document", found: "outro", what: "um boleto", missing: [] },
  });
  const wrong = markingOutcome(answer(), { ...base, expected: "contrato" });
  assert.equal(wrong.kind === "refused" && wrong.refusal.code, "wrong_kind");
  const missing = markingOutcome(answer({ faltas: ["poderes", "inventada"] }), base);
  assert.deepEqual(missing.kind === "refused" && missing.refusal.missing, ["poderes"]);
});

test("the questions are asked, never on the last round, where they become notes", () => {
  const asked = answer({
    perguntas: [{ pergunta: "Os honorários são de 30%?", motivo: "O documento deixa em branco." }],
  });
  assert.deepEqual(markingOutcome(asked, base), {
    kind: "asking",
    questions: [{ question: "Os honorários são de 30%?", why: "O documento deixa em branco." }],
  });
  const last = markingOutcome(asked, { ...base, lastRound: true });
  assert.deepEqual(last.kind === "proposal" && last.proposal.notes, ["Os honorários são de 30%?"]);
});

test("the model keeps every paragraph the marking did not name, word for word", () => {
  const outcome = markingOutcome(answer(), base);
  assert.equal(outcome.kind, "proposal");
  if (outcome.kind !== "proposal") return;
  assert.deepEqual(
    outcome.proposal.changes.map((change) => change.from),
    [2, 5],
    "in the order of the text",
  );
  assert.equal(
    composeModel(PARAGRAPHS, outcome.proposal.changes),
    [PARAGRAPHS[0], "OUTORGANTE: [[OUTORGANTE]].", PARAGRAPHS[2], PARAGRAPHS[3], "[[LOCAL_DATA]]"].join("\n\n"),
  );
  assert.equal(outcome.proposal.firm?.society, "Prado Antunes Advocacia");
});

test("a change by pieces replaces only its words; overlapping or missing paragraphs make the answer unusable", () => {
  const pieces = answer({
    trocas: [
      {
        de: 2,
        ate: 2,
        motivo: "o nome",
        texto: "",
        trechos: [{ antes: "Joana Exemplo da Silva", depois: "[[NOME]]" }],
      },
    ],
  });
  const outcome = markingOutcome(pieces, base);
  assert.ok(outcome.kind === "proposal");
  if (outcome.kind === "proposal") {
    assert.match(composeModel(PARAGRAPHS, outcome.proposal.changes), /OUTORGANTE: \[\[NOME\]\], brasileira/u);
  }
  const overlap = answer({
    trocas: [
      { de: 2, ate: 3, motivo: "a", texto: "x", trechos: [] },
      { de: 3, ate: 4, motivo: "b", texto: "y", trechos: [] },
    ],
  });
  assert.deepEqual(markingOutcome(overlap, base), { kind: "unusable" });
  assert.deepEqual(markingOutcome(answer({ trocas: [{ de: 9, ate: 9, motivo: "", texto: "", trechos: [] }] }), base), {
    kind: "unusable",
  });
});

test("what still looks like the original case is pointed out, but the firm's own data", () => {
  const body = composeModel(PARAGRAPHS, [{ from: 5, to: 5, text: "[[LOCAL_DATA]]", reason: "", pieces: [] }]);
  const people = ["Joana Exemplo da Silva", "Joana"];
  const firmTexts = firmTextsOf(PARAGRAPHS, { firmParagraphs: [3] });
  assert.deepEqual(modelChecks(body, people, "procuracao", firmTexts), [
    { kind: "person", name: "Joana Exemplo da Silva", count: 1 },
    { kind: "identifier", identifier: "cpf", count: 1 },
  ]);
  const record: FirmRecord = {
    name: "Prado Antunes Advocacia",
    cnpj: "11222333000181",
    society: "OAB/GO 1234",
    lawyers: [],
    address: null,
    postalCode: null,
    email: null,
    phone: null,
  };
  const clean =
    "OUTORGANTE: [[OUTORGANTE]].\n\nOUTORGADOS: Prado Antunes Advocacia, CNPJ 11222333000181, OAB/GO 1.234.";
  assert.deepEqual(
    modelChecks(clean, people, "procuracao", firmRecordTexts(record)),
    [],
    "the record's, however written",
  );
  assert.deepEqual(modelChecks("[COMPLETAR: os poderes] [[JUIZO]]", [], "procuracao"), [
    { kind: "to_complete", count: 1 },
    { kind: "marks", marks: ["JUIZO"] },
  ]);
});

test("OneJur saves alone only a model with nothing to look at", () => {
  const clean = "OUTORGANTE: [[OUTORGANTE]]. Poderes para o foro em geral.";
  assert.deepEqual(saveGate({ body: clean, people: [], document: "procuracao", notes: [] }), { save: true });
  assert.deepEqual(saveGate({ body: clean, people: [], document: "procuracao", notes: ["Confira os poderes."] }), {
    save: false,
    reason: "notes",
  });
  assert.deepEqual(saveGate({ body: `${clean} CPF 529.982.247-25`, people: [], document: "procuracao", notes: [] }), {
    save: false,
    reason: "checks",
  });
});

test("the marking never reads an e-mail, a CPF, a CEP or a telephone", () => {
  assert.equal(
    maskIdentifiers("joana@exemplo.com.br, CPF 123.456.789-09, CEP 74000-000, (62) 99999-0000"),
    "[e-mail], CPF [CPF], CEP [CEP], [telefone]",
  );
  const briefing = markingBriefing(PARAGRAPHS, {
    expected: "procuracao",
    exchanges: [{ questions: [{ question: "São os dados do escritório?", why: "" }], answers: ["Sim"] }],
    lastRound: true,
  });
  assert.match(briefing, /como a procuração que o escritório usa/u);
  assert.match(briefing, /§2\nOUTORGANTE: Joana Exemplo da Silva, brasileira, CPF \[CPF\]/u);
  assert.match(briefing, /Resposta: Sim/u);
  assert.match(briefing, /última rodada/u);
});

test("what the document says of the firm fills its record, the CEP, e-mail and telephone read by rule", () => {
  const firmTexts = [
    "OUTORGADOS: Prado Antunes Advocacia, CNPJ 11.222.333/0001-81, OAB/GO 1.234, Rua Um, 10, Centro, Goiânia/GO, CEP 74000-000, contato@prado.adv.br, (62) 3333-4444.",
  ];
  const firm = {
    society: "Prado Antunes Advocacia",
    cnpj: "11.222.333/0001-81",
    registration: "OAB/GO 1.234",
    lawyers: [],
    address: { street: "Rua Um", number: "10", complement: "", district: "Centro", city: "Goiânia", uf: "go" },
  };
  assert.deepEqual(officeOf({ firm, firmParagraphs: [3] }, firmTexts), {
    postal_code: "74000000",
    street: "Rua Um",
    address_number: "10",
    district: "Centro",
    city: "Goiânia",
    uf: "GO",
    email: "contato@prado.adv.br",
    phone: "6233334444",
    society_uf: "GO",
    society_number: "1234",
    cnpj: "11222333000181",
  });
  assert.deepEqual(officeOf({ firm, firmParagraphs: [] }, firmTexts), {}, "only once the data is the firm's");
  assert.equal(officeOf({ firm, firmParagraphs: [3] }, ["sem CNPJ escrito"]).cnpj, undefined, "a CNPJ not written");
});
