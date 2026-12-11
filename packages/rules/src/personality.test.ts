import assert from "node:assert/strict";
import test from "node:test";

import { examplesOf, personalityOutputOf, profileForModel, profileOf, siteAddressOf } from "./personality.ts";

const answer = {
  apresentacao: { nome: "Exemplo Advocacia", sobre: "Atendemos famílias — com calma!", cidades: ["Goiânia", "", 3] },
  tratamento: "senhor",
  tom: "formal",
  tamanho: "explicadas",
  areas: [{ area: "Família", aceita: "Divórcio e guarda.", nao_aceita: "" }, { area: "" }, "x"],
  fora_do_horario: "Respondemos no próximo dia útil 🙂",
  honorarios: "",
  duvidas: "",
  evitar: ["Falar de valores", 7],
  exemplos: [
    { situacao: "Primeira mensagem", mensagem: "Bom dia. Como podemos ajudar?" },
    { situacao: "", mensagem: "sem situação" },
    { situacao: "Documento", mensagem: "Envie a sua identidade, por favor." },
    { situacao: "Preço", mensagem: "Os honorários dependem do caso." },
    { situacao: "Quarto", mensagem: "Sobra." },
  ],
};

test("a profile keeps only its own fields, each within the rules of writing and its size", () => {
  const profile = profileOf(answer);
  assert.ok(profile);
  assert.equal(profile.apresentacao.sobre, "Atendemos famílias, com calma.");
  assert.deepEqual(profile.apresentacao.cidades, ["Goiânia"]);
  assert.equal(profile.tratamento, "senhor");
  assert.equal(profile.tom, "formal");
  assert.equal(profile.tamanho, "explicadas");
  assert.deepEqual(profile.areas, [{ area: "Família", aceita: "Divórcio e guarda.", nao_aceita: "" }]);
  assert.equal(profile.fora_do_horario, "Respondemos no próximo dia útil");
  assert.deepEqual(profile.evitar, ["Falar de valores"]);
});

test("a choice outside its list falls back to the default, and what is no object is no profile", () => {
  const profile = profileOf({ tratamento: "tu", tom: "gritado", tamanho: 3 });
  assert.equal(profile?.tratamento, "voce");
  assert.equal(profile?.tom, "proximo");
  assert.equal(profile?.tamanho, "curtas");
  assert.equal(profileOf(null), null);
  assert.equal(profileOf([answer]), null);
  assert.equal(profileOf("perfil"), null);
});

test("the examples are at most three, each with its situation and its message", () => {
  const examples = examplesOf(answer.exemplos);
  assert.deepEqual(
    examples.map((example) => example.situacao),
    ["Primeira mensagem", "Documento", "Preço"],
  );
  assert.equal(personalityOutputOf({ ...answer, exemplos: [] }), null);
  assert.equal(personalityOutputOf(answer)?.examples.length, 3);
});

test("a conversation's model reads the profile without the fees and doubts unless it answers a doubt", () => {
  const profile = profileOf({ ...answer, honorarios: "Combinamos no contrato." });
  assert.ok(profile);
  assert.equal("honorarios" in profileForModel(profile), false);
  assert.equal(profileForModel(profile, true).honorarios, "Combinamos no contrato.");
});

test("the site's address is made whole, and what is no address is refused", () => {
  assert.equal(siteAddressOf("exemplo.adv.br"), "https://exemplo.adv.br");
  assert.equal(siteAddressOf(" http://exemplo.adv.br/sobre "), "http://exemplo.adv.br/sobre");
  assert.equal(siteAddressOf(""), null);
  assert.equal(siteAddressOf("ftp://exemplo.adv.br"), null);
  assert.equal(siteAddressOf("exemplo"), null);
  assert.equal(siteAddressOf("exemplo .adv.br"), null);
  assert.equal(siteAddressOf(`exemplo.adv.br/${"a".repeat(300)}`), null);
});
