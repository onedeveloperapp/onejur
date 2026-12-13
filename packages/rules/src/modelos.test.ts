import assert from "node:assert/strict";
import test from "node:test";

import { attorneyPowers, checkModel, fillGaps, gapsOf, marksOf, modelMarks, unknownMarks } from "./modelos.ts";

test("a piece takes the piece's marks, never a person's own", () => {
  assert.deepEqual(unknownMarks("[[JUIZO]] [[PARTES]] contra [[RE]]", "peticao"), []);
  assert.deepEqual(unknownMarks("[[JUIZO]] [[CPF]] [[ENDERECO]]", "peca_processo"), ["CPF", "ENDERECO"]);
});

test("a paper takes the person's marks, and each declaration its own", () => {
  assert.deepEqual(unknownMarks("[[OUTORGANTE]] [[OUTORGADOS]] [[LOCAL_DATA]]", "procuracao"), []);
  assert.deepEqual(unknownMarks("[[NOME]] [[TITULAR]] [[RELACAO]]", "declaracao_residencia"), []);
  assert.deepEqual(unknownMarks("[[NOME]] [[TITULAR]]", "declaracao_hipossuficiencia"), ["TITULAR"]);
  assert.deepEqual(unknownMarks("[[GRATUIDADE_PARA]]", "declaracao_hipossuficiencia"), []);
  assert.deepEqual(unknownMarks("[[GRATUIDADE_PARA]] [[JUIZO]]", "contrato"), ["GRATUIDADE_PARA", "JUIZO"]);
  assert.ok(modelMarks("declaracao_residencia").includes("TITULAR"));
});

test("a typo of a mark is caught, as it is written, once", () => {
  assert.deepEqual(unknownMarks("[[JUIZ0]] e [[JUIZ0]] e [[juizo]] e [[]]", "peticao"), ["JUIZ0", "juizo", ""]);
  assert.deepEqual(marksOf("[[RE]] [[RE]] [[PARTES]]"), ["RE", "PARTES"]);
});

test("what a text lacks, each once, with what it asks", () => {
  const gaps = gapsOf("[COMPLETAR: o voo] e [completar] e [COMPLETAR: o voo] e [ COMPLETAR ;  a data ]");
  assert.deepEqual(gaps, [
    { mark: "[COMPLETAR: o voo]", label: "o voo", times: 2 },
    { mark: "[completar]", label: "", times: 1 },
    { mark: "[ COMPLETAR ;  a data ]", label: "a data", times: 1 },
  ]);
  assert.equal(
    fillGaps("[COMPLETAR: o voo] e [COMPLETAR: o voo] e [completar]", { "[COMPLETAR: o voo]": " AD 4321 " }),
    "AD 4321 e AD 4321 e [completar]",
  );
});

test("the check before saving: the kind, then the marks", () => {
  assert.deepEqual(checkModel("piece", "texto"), { code: "model_document" });
  assert.deepEqual(checkModel("procuracao", "[[OUTORGANTE]] [[JUIZO]]"), { code: "model_marks", marks: ["JUIZO"] });
  assert.equal(checkModel("procuracao", "[[OUTORGANTE]] [COMPLETAR: os poderes]"), null);
});

test("the special powers a power of attorney writes, read from its words", () => {
  assert.deepEqual(
    attorneyPowers("receber e dar quitação, firmar compromisso e assinar declaração de hipossuficiência"),
    {
      discharge: true,
      hardship: true,
    },
  );
  assert.deepEqual(attorneyPowers("dar plena QUITAÇÃO; declarar a pobreza"), { discharge: true, hardship: true });
  assert.deepEqual(attorneyPowers("poderes para o foro em geral"), { discharge: false, hardship: false });
});
