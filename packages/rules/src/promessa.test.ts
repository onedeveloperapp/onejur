import assert from "node:assert/strict";
import { test } from "node:test";
import { PROMISE_CASES } from "./promessa-casos.ts";
import { promiseIn, promisesIn } from "./promessa.ts";

test("each case says the promise it holds, or none", () => {
  for (const [text, words] of PROMISE_CASES) assert.equal(promiseIn(text), words, text);
});

test("the firm's answers to its clients' doubts, quoting the question, promise nothing", () => {
  const doubts =
    "Quanto tempo dura o processo?\nNão é possível dar um prazo, porque depende do Judiciário.\n\nÉ causa ganha?\n" +
    "Não é possível dizer que nenhuma causa é ganha, porque a decisão final é do Judiciário.";
  assert.equal(promiseIn(doubts), null);
  assert.equal(promiseIn("Sem entrada + 30% sobre o proveito econômico do êxito."), null);
});

test("the words come back as the text writes them, accents and capitals kept", () => {
  assert.equal(promiseIn("Fique tranquilo. É CAUSA GANHA, e o senhor recebe logo."), "CAUSA GANHA");
  assert.equal(promiseIn("A indenização é garantida."), "indenização é garantida");
});

test("every text of a record that promises is found by its place, a key left out at the top skipped", () => {
  const profile = {
    apresentacao: { nome: "Exemplo", sobre: "Garantimos o resultado." },
    evitar: ["Falar em causa ganha"],
    areas: [{ area: "Cível", aceita: "Tudo", nao_aceita: "Nada" }],
  };
  assert.deepEqual(promisesIn(profile, ["evitar"]), [{ place: "apresentacao.sobre", words: "Garantimos" }]);
  assert.deepEqual(
    promisesIn({ tipos: [{ nome: "Ok", pecas: ["Petição", "Causa ganha em 30 dias"] }] }).map((item) => item.place),
    ["tipos.0.pecas.1"],
  );
  assert.deepEqual(promisesIn({ evitar: { x: "causa ganha" } }, ["evitar"]), []);
});
