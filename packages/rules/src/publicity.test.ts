import assert from "node:assert/strict";
import test from "node:test";

import {
  checkMessage,
  checkTemplate,
  paramCountOf,
  placeholdersOf,
  renderTemplate,
  type TemplateDraft,
} from "./publicity.ts";

const found = (draft: TemplateDraft) => checkTemplate(draft).map((finding) => `${finding.severity}:${finding.code}`);

const draft = (changes: Partial<TemplateDraft> = {}): TemplateDraft => ({
  name: "aviso_de_audiencia",
  category: "utility",
  body: "Olá, {{1}}. Sua audiência está marcada para {{2}}.",
  headerText: null,
  footerText: "Responda SAIR para não receber mais.",
  ...changes,
});

test("a message is checked for what the bar's rules on advertising weigh, by its words", () => {
  assert.deepEqual(checkMessage("Com certeza você recebe a indenização, garantimos 100%."), ["promises_result"]);
  assert.deepEqual(checkMessage("A consulta é grátis e sem custo."), ["speaks_of_price"]);
  assert.deepEqual(checkMessage("Só hoje: últimas vagas para entrar com a ação."), ["presses"]);
  assert.deepEqual(checkMessage("Recebemos os seus documentos. O escritório vai analisar o seu caso."), []);
  // Each finding once, in a fixed order, whatever order the text says them in.
  assert.deepEqual(checkMessage("Aproveite o desconto: vitória certa, garantido."), [
    "promises_result",
    "speaks_of_price",
    "presses",
  ]);
  // Accents and capitals do not hide a word.
  assert.deepEqual(checkMessage("HONORÁRIOS SÓ NO FINAL"), ["speaks_of_price"]);
  // A word that only contains one of them is not one of them.
  assert.deepEqual(checkMessage("O embarque foi gratificante e o descontentamento passou."), []);
});

test("the values of a template go where its placeholders are, in order", () => {
  const body = "Olá, {{1}}. Sua audiência é em {{2}}. Até lá, {{ 1 }}.";
  assert.deepEqual(placeholdersOf(body), [1, 2, 1]);
  assert.equal(paramCountOf(body), 2);
  assert.equal(
    renderTemplate(body, ["Maria", "12 de novembro"]),
    "Olá, Maria. Sua audiência é em 12 de novembro. Até lá, Maria.",
  );
  // A value that is missing leaves its placeholder in sight, never a hole in the sentence.
  assert.equal(renderTemplate("Olá, {{1}}. Dia {{2}}.", ["Maria"]), "Olá, Maria. Dia {{2}}.");
  assert.equal(paramCountOf("Sem valores."), 0);
  // A named placeholder is not a numbered one: the values are given in order.
  assert.deepEqual(placeholdersOf("Olá, {{nome}}."), []);
});

test("a template within the vendor's limits and with no word to weigh has nothing to report", () => {
  assert.deepEqual(found(draft()), []);
  assert.deepEqual(found(draft({ headerText: "Audiência de {{1}}", footerText: null })), []);
});

test("what the vendor would refuse is an error, each with its own code", () => {
  assert.deepEqual(found(draft({ name: "Aviso de Audiência" })), ["error:invalid_name"]);
  assert.deepEqual(found(draft({ name: "a".repeat(513) })), ["error:invalid_name"]);
  assert.deepEqual(found(draft({ name: "" })), ["error:invalid_name"]);
  assert.deepEqual(found(draft({ category: "service" })), ["error:invalid_category"]);
  assert.deepEqual(found(draft({ body: "   " })), ["error:empty_body"]);
  assert.deepEqual(found(draft({ body: "a".repeat(1025) })), ["error:body_too_long"]);
  assert.deepEqual(found(draft({ body: "a".repeat(1024) })), []);
  assert.deepEqual(found(draft({ headerText: "a".repeat(61) })), ["error:header_too_long"]);
  assert.deepEqual(found(draft({ headerText: "{{1}} e {{2}}" })), ["error:header_too_many_values"]);
  assert.deepEqual(found(draft({ footerText: "a".repeat(61) })), ["error:footer_too_long"]);
  assert.deepEqual(found(draft({ footerText: "Até {{1}}." })), ["error:footer_with_value"]);
});

test("the placeholders of the body run from 1 with no gap, because the values are given in order", () => {
  assert.deepEqual(found(draft({ body: "Olá, {{2}}." })), ["error:placeholders_not_in_sequence"]);
  assert.deepEqual(found(draft({ body: "Olá, {{1}}. Dia {{3}}." })), ["error:placeholders_not_in_sequence"]);
  assert.deepEqual(found(draft({ body: "Dia {{2}}, {{1}}." })), []);
  assert.deepEqual(found(draft({ body: "Sem valores." })), []);
});

test("a promise, a word about price, pressure and the marketing category are pointed at, never refused", () => {
  assert.deepEqual(found(draft({ body: "Sua indenização é garantida, {{1}}." })), ["warning:promises_result"]);
  assert.deepEqual(found(draft({ body: "Olá, {{1}}. É causa ganha." })), ["warning:promises_result"]);
  assert.deepEqual(found(draft({ body: "Olá, {{1}}. Você tem 100% de chance." })), ["warning:promises_result"]);
  assert.deepEqual(found(draft({ body: "Análise GRÁTIS do seu caso, {{1}}." })), ["warning:speaks_of_price"]);
  assert.deepEqual(found(draft({ body: "Olá, {{1}}. Não cobramos honorários antes do resultado." })), [
    "warning:speaks_of_price",
  ]);
  assert.deepEqual(found(draft({ body: "Última chance, {{1}}." })), ["warning:presses"]);
  assert.deepEqual(found(draft({ category: "marketing" })), ["warning:marketing_category"]);
  assert.deepEqual(found(draft({ body: "Olá, {{1}}. O embarque foi gratificante." })), []);
  // Every finding of words is a warning: nothing stops the lawyer who weighed it.
  assert.equal(
    checkTemplate(draft({ category: "marketing", body: "Consulta gratuita e vitória certa, {{1}}." })).every(
      (finding) => finding.severity === "warning",
    ),
    true,
  );
});
