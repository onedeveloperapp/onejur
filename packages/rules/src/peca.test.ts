import assert from "node:assert/strict";
import test from "node:test";

import {
  courtLine,
  fillPiece,
  maskPeople,
  pieceBriefing,
  pieceLibrary,
  factsBriefing,
  maskNamesNumbered,
  readPiece,
  restoreNames,
  unwritableCharacters,
  type PieceLawsuit,
} from "./peca.ts";

// Every person and firm here is invented.
const NAMES = ["Joana Exemplo da Silva"];

test("the AI never reads who the case is about", () => {
  assert.equal(
    maskPeople("Joana Exemplo da Silva contou que JOANA foi atendida; a Joaninha não.", NAMES),
    "[nome] contou que [nome] foi atendida; a Joaninha não.",
  );
  const briefing = pieceBriefing({
    template: "[[JUIZO]]\n\nOs fatos: [COMPLETAR: os fatos].",
    facts: { relatos: [{ cronologia: "Joana pagou R$ 100 e ligou para (62) 99999-0000." }] },
    library: [
      { key: "lei::8078#14", citation: "art. 14 da Lei nº 8.078", title: "CDC, art. 14", quote: "O fornecedor..." },
    ],
    names: NAMES,
  });
  assert.doesNotMatch(briefing, /Joana/u);
  assert.doesNotMatch(briefing, /99999/u);
  assert.match(briefing, /\[nome\] pagou/u);
  assert.ok(
    briefing.indexOf("MODELO") < briefing.indexOf("BIBLIOTECA") &&
      briefing.indexOf("BIBLIOTECA") < briefing.indexOf("FATOS"),
    "what does not change first",
  );
});

test("the library carries first what the model cites, never a source cut", () => {
  const library = [
    { key: "lei::10406#927", citation: "art. 927 da Lei nº 10.406", title: "CC, art. 927", quote: "x".repeat(50) },
    { key: "lei::8078#14", citation: "art. 14 da Lei nº 8.078", title: "CDC, art. 14", quote: "y".repeat(50) },
  ];
  const carried = pieceLibrary("Nos termos do art. 14 da Lei nº 8.078.", library);
  assert.equal(carried[0]?.como_citar, "art. 14 da Lei nº 8.078");
  const tight = pieceLibrary("", library, 160);
  assert.ok(tight.every((item) => !("trecho" in item) || item.trecho!.length === 50));
});

test("the gate: uncovered citations, what is left to complete, marks of a person, unknown marks", () => {
  const keys = new Set(["lei::8078#14"]);
  const clean = readPiece(
    "A responsabilidade é objetiva, nos termos do art. 14 da Lei nº 8.078, e [[RE]] responde.".repeat(2),
    keys,
  );
  assert.deepEqual(clean.blockers, []);
  const dirty = readPiece(
    "Nos termos do art. 927 da Lei nº 10.406, [nome] pagou. [COMPLETAR: o valor]. [[CPF]] e mais texto para passar do mínimo.",
    keys,
  );
  assert.deepEqual(dirty.blockers, ["uncovered_citations", "to_complete", "person_marks", "unknown_marks"]);
  assert.equal(dirty.citations[0]?.covered, false);
});

const LAWSUIT: PieceLawsuit = {
  kind: "juizado",
  comarca: "Anápolis",
  unit: null,
  opponentName: "Empresa Exemplo Ltda.",
  opponentDoc: "11222333000181",
  claimants: [
    {
      name: "Joana Exemplo da Silva",
      nationality: "Brasileira",
      maritalStatus: "Solteira",
      profession: "Professora",
      cpf: "52998224725",
      address: "Rua das Flores, 100, Anápolis/GO, CEP 75000-000",
      claimCents: 1_000_000,
      freeJustice: true,
      priority: false,
    },
  ],
  lawyers: [{ name: "Helena Prado Exemplo", registrations: ["OAB/GO 12345"] }],
};

test("the marks filled at approval; an empty one takes its paragraph away", () => {
  const text = [
    "EXCELENTÍSSIMO(A) SENHOR(A) JUIZ(A) DE DIREITO DO [[JUIZO]]",
    "[[PARTES]], vem propor ação em face de [[RE]].",
    "[[GRATUIDADE]]",
    "[[PRIORIDADE]]",
    "Dá-se à causa o valor de [[VALOR_DA_CAUSA]].",
    "[[ADVOGADOS]]",
  ].join("\n\n");
  const filled = fillPiece(text, LAWSUIT);
  assert.ok(filled.ok);
  if (!filled.ok) return;
  assert.match(filled.text, /DO Juizado Especial Cível da Comarca de Anápolis/u);
  assert.match(
    filled.text,
    /Joana Exemplo da Silva, brasileira, solteira, professora, inscrita no CPF sob o nº 529\.982\.247-25, residente em Rua das Flores/u,
  );
  assert.match(filled.text, /em face de Empresa Exemplo Ltda\., inscrita no CNPJ sob o nº 11\.222\.333\/0001-81\./u);
  assert.match(filled.text, /requer os benefícios da gratuidade da justiça/u);
  assert.doesNotMatch(filled.text, /prioridade/u);
  assert.match(filled.text, /valor de R\$ 10\.000,00\./u);
  assert.match(filled.text, /Helena Prado Exemplo\nOAB\/GO 12345$/u);
  assert.deepEqual(fillPiece("[[RE]] e [[JUIZO]]", { ...LAWSUIT, opponentName: null, comarca: null }), {
    ok: false,
    missing: ["comarca", "opponent"],
  });
});

test("a lawsuit against more than one opposing party names each with its CNPJ or CPF", () => {
  const filled = fillPiece("[[PARTES]], vem propor ação em face de [[RE]].", {
    ...LAWSUIT,
    opponents: [
      { name: "Empresa Exemplo Ltda.", doc: "11222333000181" },
      { name: "Agência Exemplo de Viagens Ltda.", doc: null },
      { name: "Pessoa Exemplo", doc: "11144477735" },
    ],
  });
  assert.ok(filled.ok);
  if (!filled.ok) return;
  assert.match(
    filled.text,
    /em face de Empresa Exemplo Ltda\., inscrita no CNPJ sob o nº 11\.222\.333\/0001-81, Agência Exemplo de Viagens Ltda\. e Pessoa Exemplo, inscrita no CPF sob o nº 111\.444\.777-35\./u,
  );
});

test("the court line names the comarca once, as the court names its unit", () => {
  assert.equal(
    courtLine("Juizado Especial Cível da Comarca de Angra dos Reis", "juizado", "Angra dos Reis"),
    "Juizado Especial Cível da Comarca de Angra dos Reis",
  );
  assert.equal(
    courtLine("Juizado Especial Cível da Comarca da Capital", "juizado", "Rio de Janeiro"),
    "Juizado Especial Cível da Comarca da Capital",
  );
  assert.equal(
    courtLine("Juizado Especial Cível do Distrito Federal", "juizado", "Brasília"),
    "Juizado Especial Cível do Distrito Federal",
  );
  assert.equal(
    courtLine("2º Juizado Especial Cível de Anápolis", "juizado", "Anápolis"),
    "2º Juizado Especial Cível de Anápolis",
  );
  assert.equal(
    courtLine("2º Juizado Especial Cível", "juizado", "Anápolis"),
    "2º Juizado Especial Cível da Comarca de Anápolis",
  );
  assert.equal(courtLine(null, "comum", "Anápolis"), "Vara Cível da Comarca de Anápolis");
  assert.equal(courtLine("  ", null, "Anápolis"), "Juizado Especial Cível da Comarca de Anápolis");
  const filled = fillPiece("JUIZ(A) DE DIREITO DO [[JUIZO]]", {
    ...LAWSUIT,
    comarca: "Rio de Janeiro",
    unit: "Juizado Especial Cível da Comarca da Capital",
  });
  assert.deepEqual(filled, { ok: true, text: "JUIZ(A) DE DIREITO DO Juizado Especial Cível da Comarca da Capital" });
});

test("a character the PDF cannot write holds the piece, never left out in silence", () => {
  assert.deepEqual(unwritableCharacters("Ação nº 5 – “prazo” de 30% … € ≥ 10 → ok ✓ ≥"), ["≥", "→", "✓"]);
  const read = readPiece("O valor é ≥ R$ 100,00 e a parte autora pede a devolução do que pagou a mais.", new Set());
  assert.ok(read.blockers.includes("unwritable"));
  assert.deepEqual(read.unwritable, ["≥"]);
});

test("the facts for the client: names numbered for the AI, given back by first name", () => {
  const names = ["Joana Exemplo da Silva", "Pedro Exemplo"];
  assert.equal(
    maskNamesNumbered("Joana Exemplo da Silva viajou com Pedro; JOANA pagou.", names),
    "[nome 1] viajou com [nome 2]; [nome 1] pagou.",
  );
  assert.equal(restoreNames("Você viajou com [nome 2] e [nome 9].", names), "Você viajou com Pedro e .");
  const briefing = factsBriefing("Joana pagou R$ 100 e ligou para (62) 99999-0000.", names);
  assert.doesNotMatch(briefing, /Joana|99999/u);
});
