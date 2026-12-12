import assert from "node:assert/strict";
import { test } from "node:test";
import { firmInSentence } from "@onejur/rules/firm-name";

test("a firm whose name starts with Escritório is said once", () => {
  assert.equal(
    firmInSentence("Aqui é o assistente virtual do escritório Escritório Prado Advocacia."),
    "Aqui é o assistente virtual do Escritório Prado Advocacia.",
  );
  assert.equal(firmInSentence("Entre no escritório escritorio Silva"), "Entre no escritorio Silva");
});

test("any other name, and the word alone, stay as they are", () => {
  assert.equal(firmInSentence("do escritório Prado Advocacia"), "do escritório Prado Advocacia");
  assert.equal(firmInSentence("O escritório vai ver como ajudar."), "O escritório vai ver como ajudar.");
  assert.equal(firmInSentence("escritórios Escritório"), "escritórios Escritório");
});
