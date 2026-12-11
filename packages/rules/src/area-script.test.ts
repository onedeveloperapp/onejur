import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  areaOfferText,
  calledText,
  exampleConversations,
  keyOf,
  newScriptKey,
  refusalText,
  scriptHoles,
  scriptOf,
  scriptQuestionText,
  triageScriptOf,
  typeQuestionText,
  type AreaScript,
} from "./area-script.ts";
import { triageVerdict } from "./area-triage.ts";

// An invented family area, as the task could answer it.
const ANSWER = {
  tipos: [
    {
      chave: "divorcio",
      nome: "Divórcio consensual",
      documentos: [
        { chave: "rg", nome: "RG ou CNH", tipo: "identity", por: "pessoa", essencial: true },
        { chave: "certidao", nome: "Certidão de casamento", tipo: "qualquer", por: "caso", essencial: true },
        { chave: "certidao", nome: "Matrícula do imóvel", tipo: "other", por: "caso", essencial: false },
      ],
      pecas: ["Petição inicial de divórcio"],
    },
    { chave: "", nome: "Pensão alimentícia", documentos: [], pecas: [] },
  ],
  perguntas: [
    {
      chave: "bens",
      texto: "Há bens a dividir?",
      tipos: ["divorcio", "inexistente"],
      opcoes: [
        { chave: "nao", texto: "Não", criterio: "segue" },
        { chave: "exterior", texto: "Sim, no exterior", criterio: "pessoa" },
      ],
    },
    { chave: "curta", texto: "Ok?", tipos: [], opcoes: [{ chave: "a", texto: "a", criterio: "segue" }] },
    {
      chave: "cidade",
      texto: "Mora em Goiás?",
      tipos: [],
      opcoes: [
        { chave: "sim", texto: "Sim", criterio: "segue" },
        { chave: "nao", texto: "Não", criterio: "nao_atendemos" },
      ],
    },
  ],
  etapas: [{ chave: "cejusc", nome: "Audiência no CEJUSC", fase: "processo" }],
  tarefas: [{ chave: "calculo", nome: "Cálculo da pensão", quem: "one", fase: "peca", tipos: ["pensao_alimenticia"] }],
  honorarios: "Cobramos 30% do que o cliente receber — sem custo antes!",
  duvidas: "",
  recusa: "",
  tribunais: [{ tribunal: "TJGO", sistema: "Projudi" }],
  sensiveis: [{ dado: "criancas", nome: "Dados dos filhos", guarda_anos: 50 }],
};

const script = scriptOf(ANSWER) as AreaScript;

describe("scriptOf", () => {
  it("keeps the shape the database checks, a key for every item and each repeated key made its own", () => {
    assert.deepEqual(
      script.tipos.map((type) => type.chave),
      ["divorcio", "pensao_alimenticia"],
    );
    assert.deepEqual(
      script.tipos[0]?.documentos.map((document) => document.chave),
      ["rg", "certidao", "certidao_2"],
    );
    // A kind OneJur does not read is "other", named by the script.
    assert.equal(script.tipos[0]?.documentos[1]?.tipo, "other");
    assert.equal(script.tipos[0]?.documentos[2]?.essencial, false);
  });

  it("drops a question with fewer than two options, and a kind of case the script does not have", () => {
    assert.deepEqual(
      script.perguntas.map((question) => question.chave),
      ["bens", "cidade"],
    );
    assert.deepEqual(script.perguntas[0]?.tipos, ["divorcio"]);
  });

  it("leaves OneJur's own work out of the work outside the lawsuit, and keeps a datum at most 30 years", () => {
    assert.equal(script.tarefas[0]?.quem, "escritorio");
    assert.deepEqual(script.tarefas[0]?.tipos, ["pensao_alimenticia"]);
    assert.equal(script.sensiveis[0]?.guarda_anos, 30);
  });

  it("keeps every text within the rules of writing", () => {
    assert.equal(script.honorarios, "Cobramos 30% do que o cliente receber, sem custo antes.");
  });

  it("is none with no kind of case", () => {
    assert.equal(scriptOf({ ...ANSWER, tipos: [] }), null);
    assert.equal(scriptOf(null), null);
    assert.equal(scriptOf([]), null);
  });

  it("makes a key from a name", () => {
    assert.equal(keyOf("", "Guarda de filhos"), "guarda_de_filhos");
    assert.equal(keyOf("Já-Feito", "x"), "ja_feito");
    assert.equal(keyOf("", "?"), "item_x");
  });
});

describe("the triage's texts", () => {
  it("numbers the options of each question, and of the kind of case with another subject", () => {
    assert.ok(
      typeQuestionText(script, "Família", "voce").includes(
        "1. Divórcio consensual\n2. Pensão alimentícia\n3. Outro assunto",
      ),
    );
    assert.equal(
      scriptQuestionText(script.perguntas[0] as AreaScript["perguntas"][number]),
      "Há bens a dividir?\n1. Não\n2. Sim, no exterior\nResponda com o número.",
    );
  });

  it("says the firm's words on a refusal and on its fees, and a kind refusal where the firm wrote none", () => {
    assert.ok(refusalText(script, "Família", "voce").includes("não vai poder cuidar deste caso de Família"));
    assert.equal(refusalText({ ...script, recusa: "Não cuidamos disso." }, "Família", "voce"), "Não cuidamos disso.");
    assert.ok(areaOfferText(script, "voce").includes("Cobramos 30%"));
    assert.ok(areaOfferText(script, "voce").includes("1. Quero seguir\n2. Tenho dúvidas\n3. Agora não"));
  });

  it("follows the profile's treatment in every fixed text (ID-A10)", () => {
    for (const said of [
      typeQuestionText(script, "Família", "senhor"),
      refusalText(script, "Família", "senhor"),
      areaOfferText(script, "senhor"),
      calledText("senhor"),
    ]) {
      assert.ok(said.includes("o senhor ou a senhora"), said);
      assert.ok(!/\bvocê\b/u.test(said), said);
    }
    assert.ok(calledText("voce").includes("com você"));
  });

  it("writes the conversations of example with the very texts OneJur sends, by the firm's table", () => {
    const [goes, ends] = exampleConversations(script, "Família", "voce");
    assert.equal(goes?.mensagens.at(-1)?.texto, areaOfferText(script, "voce"));
    assert.ok(
      goes?.mensagens.some(
        (message) =>
          message.quem === "escritorio" &&
          message.texto === scriptQuestionText(script.perguntas[0] as AreaScript["perguntas"][number]),
      ),
    );
    // The first question with an answer that ends the triage: here the one a person decides.
    assert.equal(ends?.titulo, "Um caso que uma pessoa decide");
    assert.equal(ends?.mensagens.at(-1)?.texto, calledText("voce"));
    // And what the table decides for those answers is what the example ends with.
    const verdict = triageVerdict(triageScriptOf(script), {
      type: "divorcio",
      answers: { bens: "exterior", cidade: "sim" },
    });
    assert.equal(verdict.outcome, "person");
  });
});

it("the client's first message of an example ends with one period, whatever the kind's name ends with", () => {
  const script = scriptOf({
    tipos: [{ chave: "divorcio", nome: "Divórcio consensual.", documentos: [], pecas: [] }],
    perguntas: [],
    recusa: "",
  });
  assert.ok(script);
  const [conversation] = exampleConversations(script, "Família", "voce");
  assert.equal(conversation?.mensagens[0]?.texto, "Oi, preciso de ajuda com divórcio consensual.");
});

describe("a script being corrected by hand", () => {
  it("has no hole as OneJur wrote it", () => {
    assert.deepEqual(scriptHoles(script), []);
  });

  it("names each text left blank, and a question with fewer than two answers", () => {
    const edited = structuredClone(script);
    edited.tipos[0]!.nome = " ";
    edited.tipos[0]!.documentos[1]!.nome = "x";
    edited.perguntas[0]!.opcoes.length = 1;
    edited.perguntas[0]!.opcoes[0]!.texto = "";
    edited.tribunais.push({ tribunal: "", sistema: "PJe" });
    assert.deepEqual(scriptHoles(edited), [
      "tipos.0.nome",
      "tipos.0.documentos.1.nome",
      "perguntas.0.opcoes.0.texto",
      "perguntas.0.opcoes",
      `tribunais.${edited.tribunais.length - 1}.tribunal`,
    ]);
  });

  it("gives a line the person adds a key of its own", () => {
    assert.equal(newScriptKey("doc", []), "doc_1");
    assert.equal(newScriptKey("doc", ["rg", "doc_3"]), "doc_4");
    assert.equal(newScriptKey("doc", ["rg", "doc_2", "doc_4"]), "doc_5");
    assert.equal(keyOf(newScriptKey("doc", ["doc_3"]), ""), "doc_2");
  });
});
