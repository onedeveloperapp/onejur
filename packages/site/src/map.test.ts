import assert from "node:assert/strict";
import { test } from "node:test";

import { checkPageCopy } from "./copy.ts";
import { prado } from "./fixture.ts";
import { DESCRIPTION_MAX, TITLE_MAX, mapPages, reviewMap, wantedPages } from "./map.ts";
import { slugOf, subdomainOf, uniqueSlug } from "./slug.ts";

test("the map has the home, an area per page, the team, the contact, the vacancies, the articles and privacy", () => {
  const paths = wantedPages(prado()).map((page) => page.path);
  assert.deepEqual(paths, [
    "/",
    "/areas/direito-do-consumidor",
    "/areas/direito-trabalhista",
    "/areas/direito-previdenciario",
    "/equipe",
    "/contato",
    "/trabalhe-conosco",
    "/trabalhe-conosco/advogado-trabalhista-junior",
    "/artigos",
    "/artigos/quanto-tempo-demora-uma-acao-contra-o-banco",
    "/privacidade",
  ]);
});

test("a page with nobody, no vacancy or no article is left out", () => {
  const facts = { ...prado(), team: [], vacancies: [], articles: [] };
  const roles = wantedPages(facts).map((page) => page.role);
  assert.deepEqual(roles, ["inicio", "area", "area", "area", "contato", "privacidade"]);
});

test("the proposed map has no problem: every title and description fits and none repeats", () => {
  const pages = mapPages(prado());
  assert.deepEqual(reviewMap(pages), []);
  for (const page of pages) {
    assert.ok(page.title.length <= TITLE_MAX, page.title);
    assert.ok(page.description.length <= DESCRIPTION_MAX, page.description);
  }
  assert.equal(pages[1]!.title, "Direito do Consumidor em Goiânia · Prado Advocacia");
});

test("what OneJur proposes for the map passes the OAB's rule", () => {
  for (const page of mapPages(prado())) assert.deepEqual(checkPageCopy(page, null), [], page.key);
});

test("a written title that repeats another page's gives way to the proposed one", () => {
  const written = new Map([
    ["inicio", { title: "Prado Advocacia" }],
    ["contato", { title: "prado advocacia" }],
  ]);
  const pages = mapPages(prado(), written);
  assert.equal(pages.find((page) => page.key === "inicio")!.title, "Prado Advocacia");
  assert.equal(pages.find((page) => page.key === "contato")!.title, "Contato em Goiânia · Prado Advocacia");
  assert.deepEqual(reviewMap(pages), []);
});

test("reviewMap finds an empty, a long and a repeated title, and an invalid path", () => {
  const problems = reviewMap([
    { key: "a", role: "inicio", ref: null, path: "/", title: "Início", description: "Uma." },
    { key: "b", role: "contato", ref: null, path: "/Contato", title: "início", description: "x".repeat(200) },
    { key: "c", role: "equipe", ref: null, path: "/equipe", title: "", description: "Uma." },
  ]);
  const codes = problems.map((problem) => `${problem.key}:${problem.code}`);
  assert.deepEqual(
    codes.sort(),
    [
      "b:description_too_long",
      "b:path_invalid",
      "b:title_repeated",
      "c:description_repeated",
      "c:title_missing",
    ].sort(),
  );
});

test("slugs and subdomains are plain words joined by hyphens", () => {
  assert.equal(slugOf("Direito Previdenciário: revisão do INSS"), "direito-previdenciario-revisao-do-inss");
  assert.equal(subdomainOf("Prado & Serra Advogados Associados"), "prado-serra-advogados-associados");
  assert.equal(subdomainOf("Ç"), "escritorio");
  assert.equal(uniqueSlug("prado", new Set(["prado", "prado-2"])), "prado-3");
});
