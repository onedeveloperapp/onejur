import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  criteriaChecks,
  criteriaProblems,
  HIRING_RULE_VERSION,
  protectedCriterion,
  resumeBriefing,
  resumeMarksOf,
  type ProtectedFactor,
} from "./vaga.ts";

const factorOf = (text: string): ProtectedFactor | null => protectedCriterion(text)?.factor ?? null;

// The examples of ONE's hiring.test.ts (vaga-v1), carried as they are.
describe("what a vacancy's criterion may not ask (vaga-v1)", () => {
  it("is the rule's version", () => {
    assert.equal(HIRING_RULE_VERSION, "vaga-v1");
  });

  it("finds an age, in any of its forms", () => {
    for (const text of [
      "Até 30 anos",
      "Idade entre 25 e 35 anos",
      "de 25 a 35 anos",
      "Maior de 18 anos",
      "Idade",
      "Jovem e dinâmico",
      "Nascidos após 1995",
    ]) {
      assert.equal(factorOf(text), "idade", text);
    }
    assert.deepEqual(protectedCriterion("Até 30 anos"), { factor: "idade", words: "ate 30 anos" });
  });

  it("leaves the years of experience and of the bar alone", () => {
    for (const text of [
      "10 anos de experiência",
      "No mínimo 10 anos de experiência em juizado",
      "Até 15 anos na advocacia",
      "Formada há mais de 10 anos",
      "2 anos de prática em consumidor",
    ]) {
      assert.equal(factorOf(text), null, text);
    }
  });

  it("finds sex, marital status, family, origin, race and colour", () => {
    assert.equal(factorOf("Sexo feminino"), "sexo");
    assert.equal(factorOf("Somente homens"), "sexo");
    assert.equal(factorOf("Mulher"), "sexo");
    assert.equal(factorOf("Gênero masculino"), "sexo");
    assert.equal(factorOf("Solteira"), "estado_civil");
    assert.equal(factorOf("Estado civil: casado"), "estado_civil");
    assert.equal(factorOf("Não ter filhos"), "situacao_familiar");
    assert.equal(factorOf("Não estar grávida"), "situacao_familiar");
    assert.equal(factorOf("Natural de São Paulo"), "origem");
    assert.equal(factorOf("Pessoa branca"), "raca_cor");
  });

  it("finds disability, rehabilitation, health, religion, politics, sexual orientation, looks and the photo", () => {
    assert.equal(factorOf("Sem deficiência"), "deficiencia");
    assert.equal(factorOf("Não estar em reabilitação profissional"), "reabilitacao");
    assert.equal(factorOf("Boa saúde"), "saude");
    assert.equal(factorOf("Sem doenças crônicas"), "saude");
    assert.equal(factorOf("Evangélico"), "religiao");
    assert.equal(factorOf("Sem filiação sindical"), "politica_sindicato");
    assert.equal(factorOf("Heterossexual"), "orientacao_sexual");
    assert.equal(factorOf("Boa aparência"), "aparencia");
    assert.equal(factorOf("Currículo com foto"), "foto");
  });

  it("reads a criterion about a subject the candidate knows as a subject, not as the candidate", () => {
    for (const text of [
      "Experiência em direito da pessoa com deficiência",
      "Atuação em violência de gênero",
      "Conhecimento em direito de família",
      "Prática em liberdade religiosa",
      "Experiência em direito à saúde",
    ]) {
      assert.equal(factorOf(text), null, text);
    }
    // An age or a photo is no subject, even there.
    assert.equal(factorOf("Experiência em juizado e até 30 anos"), "idade");
    assert.equal(factorOf("Experiência em audiências, com foto no currículo"), "foto");
  });

  it("lets the ordinary criteria of a law firm's vacancy pass", () => {
    for (const text of [
      "OAB ativa",
      "Prática em juizado",
      "Peças em direito do consumidor",
      "Excel",
      "Disponível para trabalhar em São Paulo",
      "Aprovado no exame da OAB",
      "Inglês intermediário",
      "Cidade de São Paulo",
      "",
    ]) {
      assert.equal(factorOf(text), null, text);
    }
    assert.equal(protectedCriterion(null), null);
  });

  it("says each criterion of a list the vacancy may not ask, by its place, and what the command keeps of each", () => {
    const list = ["OAB ativa", "Até 30 anos", "Excel", "Currículo com foto"];
    assert.deepEqual(criteriaProblems(list), [
      { index: 1, factor: "idade", words: "ate 30 anos" },
      { index: 3, factor: "foto", words: "foto" },
    ]);
    assert.deepEqual(
      criteriaChecks(list).map((check) => check.factor),
      [null, "idade", null, "foto"],
    );
  });
});

describe("what OneJur read of a résumé", () => {
  const criteria = [
    { id: "c1", position: 1, text: "OAB ativa" },
    { id: "c2", position: 2, text: "Prática em juizado" },
    { id: "c3", position: 3, text: "Inglês intermediário" },
  ];

  it("asks by the criteria's numbers and nobody's data", () => {
    assert.equal(
      resumeBriefing(criteria),
      "Critérios da vaga:\n1. OAB ativa\n2. Prática em juizado\n3. Inglês intermediário",
    );
  });

  it("keeps one mark per criterion, with its excerpt, and says not informed for what was not answered", () => {
    const marks = resumeMarksOf(
      {
        criterios: [
          { numero: 1, estado: "atendido", trecho: "  Inscrita na  OAB/GO   sob o nº 1 " },
          { numero: 2, estado: "nao_informado", trecho: "qualquer coisa" },
          { numero: 2, estado: "atendido", trecho: "repetido" },
          { numero: 9, estado: "atendido", trecho: "um critério que a vaga não tem" },
          { numero: 3, estado: "otimo", trecho: "um estado que não existe" },
        ],
      },
      criteria,
    );
    assert.deepEqual(marks, [
      { criterionId: "c1", state: "met", excerpt: "Inscrita na OAB/GO sob o nº 1" },
      { criterionId: "c2", state: "unknown", excerpt: "" },
      { criterionId: "c3", state: "unknown", excerpt: "" },
    ]);
  });

  it("cuts a long excerpt and reads an answer that is no object as nothing read", () => {
    const long = "a".repeat(600);
    assert.equal(
      resumeMarksOf({ criterios: [{ numero: 1, estado: "nao_atendido", trecho: long }] }, criteria)[0]?.excerpt.length,
      400,
    );
    assert.deepEqual(
      resumeMarksOf("texto", criteria).map((mark) => mark.state),
      ["unknown", "unknown", "unknown"],
    );
  });
});
