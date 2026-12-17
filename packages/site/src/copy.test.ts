import assert from "node:assert/strict";
import { test } from "node:test";

import { checkArticleCopy, checkPageCopy, checkSiteText, tidyContent, tidyCopy } from "./copy.ts";
import { homeContent } from "./fixture.ts";

test("the site's words are read by the OAB's rule, and the call to reach the firm is not", () => {
  assert.deepEqual(checkSiteText("O escritório atende quem mora em Goiânia. Fale pelo WhatsApp."), []);
  const codes = (text: string) => checkSiteText(text).map((finding) => finding.code);
  assert.ok(codes("O escritório mais completo de Goiânia, número 1 em consumidor.").includes("persuasive"));
  assert.ok(codes("Consulta grátis e honorários só no final.").includes("price"));
  assert.ok(codes("Indenização garantida para quem nos procura.").includes("promise"));
  assert.ok(codes("Ganhamos mais uma ação contra o banco.").includes("results"));
});

test("a page's findings say where each was found", () => {
  const content = homeContent();
  content.blocks.push({
    key: "sobre",
    kind: "text",
    heading: null,
    paragraphs: ["Somos especialistas em direito do consumidor."],
  });
  const findings = checkPageCopy({ title: "Prado Advocacia", description: "O melhor escritório de Goiânia." }, content);
  assert.deepEqual(
    findings.map((finding) => `${finding.where}:${finding.code}`),
    ["description:persuasive", "sobre:specialty"],
  );
});

test("an article's findings name the section", () => {
  const findings = checkArticleCopy({
    title: "Quanto tempo demora",
    description: "Uma resposta.",
    answer: "Depende.",
    sections: [{ question: "E depois?", answer: "Com certeza você vai ganhar." }],
  });
  assert.deepEqual(
    findings.map((finding) => finding.where),
    ["section-1"],
  );
});

test("tidyCopy mends a dash, an exclamation mark and an emoji", () => {
  assert.equal(tidyCopy("Atendemos você — pelo WhatsApp!"), "Atendemos você, pelo WhatsApp.");
  assert.equal(tidyCopy("De 10–20 dias úteis 👍"), "De 10 a 20 dias úteis");
  assert.equal(tidyCopy("Pronto!!"), "Pronto.");
  const tidy = tidyContent({ ...homeContent(), lead: "Olá — tudo certo!" });
  assert.equal(tidy.lead, "Olá, tudo certo.");
});
