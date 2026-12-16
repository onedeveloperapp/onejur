import assert from "node:assert/strict";
import test from "node:test";

import {
  checkMessage,
  checkPiece,
  checkPublicity,
  checkTemplate,
  foldText,
  paramCountOf,
  placeholdersOf,
  PUBLICITY_RULE,
  type PublicityCode,
  type PublicityKind,
  publicityLines,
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

// ---------- The rule of a firm's content ----------

/** The codes found, each once. */
const codes = (text: string, kind: PublicityKind = "caption"): PublicityCode[] => [
  ...new Set(checkPublicity(text, { kind }).findings.map((finding) => finding.code)),
];

test("folding keeps where each character came from", () => {
  const folded = foldText("Ação  Justiça");
  assert.equal(folded.text, "acao justica");
  assert.equal(folded.at.length, folded.text.length);
  assert.equal(folded.at[4], 4, "the one space stands for the first of the two");
  assert.equal(folded.at[5], 6);
});

test("an informative text passes", () => {
  const caption = [
    "Muita gente acha que, sem cartão de ponto, não há como cobrar a hora extra. A lei aceita outras provas.",
    "Mensagens de WhatsApp, e-mails, registros de acesso e testemunhas podem mostrar o horário de verdade.",
    "O pedido pode ser feito até dois anos depois da saída da empresa, e alcança os últimos cinco anos.",
    "O trabalhador pode entrar na justiça até dois anos depois da saída. A justiça gratuita vale para quem não pode pagar as custas.",
    "O auxílio paga 100% do salário de benefício. O FGTS é um direito garantido pela Constituição.",
    "Agende o atendimento no INSS pelo aplicativo ou ligue 135.",
    "O perito é um médico especialista em ortopedia.",
    "Salve para consultar depois.",
  ].join("\n");
  const check = checkPublicity(caption, { kind: "caption" });
  assert.equal(check.version, PUBLICITY_RULE);
  assert.deepEqual(check.findings, []);
});

test("fees, gratuity, discounts and payment are found (art. 3º, I)", () => {
  assert.deepEqual(codes("Consulta grátis para quem foi demitido."), ["price"]);
  assert.deepEqual(codes("Honorários só no final."), ["price"]);
  assert.deepEqual(codes("Você só paga se ganhar."), ["price"]);
  assert.deepEqual(codes("Parcelamos em até 10x."), ["price"]);
  assert.ok(codes("Desconto para aposentados.").includes("price"));
});

test("persuasive, self-aggrandizing and comparing words are found (art. 3º, IV), and a claimed specialty (art. 3º, III)", () => {
  const found = checkPublicity("Essa é a melhor forma de garantir o benefício.", { kind: "caption" }).findings;
  assert.deepEqual(found, [{ code: "persuasive", article: "art. 3º, IV", excerpt: "a melhor forma" }]);
  assert.deepEqual(codes("O melhor escritório de Goiânia."), ["persuasive"], "the narrower pattern adds nothing");
  assert.deepEqual(codes("Somos referência em direito previdenciário."), ["persuasive"]);
  assert.deepEqual(codes("Mais de 20 anos de experiência."), ["persuasive"]);
  assert.deepEqual(codes("Somos especialistas em aposentadoria."), ["specialty"]);
  assert.deepEqual(codes("Advogados especializados em INSS."), ["specialty"]);
});

test("incitement to a lawsuit or to hiring is found (art. 3º, § 1º)", () => {
  assert.deepEqual(codes("Entre na justiça contra a empresa."), ["incitement"]);
  assert.deepEqual(codes("Processe o banco."), ["incitement"]);
  assert.deepEqual(codes("Não deixe barato."), ["incitement"]);
  assert.deepEqual(codes("Contrate um advogado de confiança.", "broadcast"), ["hiring"]);
  assert.deepEqual(codes("Agende uma consulta.", "form"), ["hiring"]);
  assert.deepEqual(codes("Fale com um advogado antes de assinar.", "broadcast"), ["hiring"]);
});

test("the firm's results, clients and cases are found (art. 4º, § 2º, and art. 5º, § 3º)", () => {
  assert.deepEqual(codes("Ganhamos mais uma ação contra a companhia."), ["results"]);
  assert.deepEqual(codes("Nossa cliente recebeu a pensão."), ["results"]);
  assert.deepEqual(codes("Veja o processo 0000001-23.2099.8.09.0001."), ["results"]);
  assert.deepEqual(codes("CPF 529.982.247-25"), ["personal"]);
});

test("a promise of a result is found (art. 6º)", () => {
  assert.deepEqual(codes("Resultado garantido."), ["promise"]);
  assert.deepEqual(codes("Com certeza você vai receber."), ["promise"]);
  assert.deepEqual(codes("Causa ganha."), ["promise"]);
  assert.deepEqual(codes("Sucesso de 100%."), ["promise"]);
});

test("until the legal opinion, a post's call never reaches for the firm, while a form or a broadcast may", () => {
  assert.deepEqual(codes("Chame a gente no WhatsApp."), ["call"]);
  assert.deepEqual(codes("Link na bio."), ["call"]);
  assert.deepEqual(codes("(62) 99999-0000", "slide"), ["call"]);
  assert.deepEqual(codes("Entre em contato.", "slide"), ["call"]);
  assert.deepEqual(codes("Chame a gente no WhatsApp.", "broadcast"), []);
  assert.deepEqual(codes("Fale conosco pelo WhatsApp (62) 99999-0000.", "page"), []);
  assert.deepEqual(
    codes("Consulta grátis. Contrate já.", "page"),
    ["price", "hiring"],
    "a site page keeps every other rule",
  );
  assert.deepEqual(codes("Salve, compartilhe e siga.", "slide"), []);
});

test("the excerpt is the text's own words, accents and case kept", () => {
  const [finding] = checkPublicity("Somos REFERÊNCIA EM Previdência.", { kind: "caption" }).findings;
  assert.equal(finding?.excerpt, "REFERÊNCIA EM");
});

test("a piece is checked text by text, and a figure without its source is found (art. 3º, II)", () => {
  const check = checkPiece({
    hook: "Sem cartão de ponto, a hora extra ainda pode ser provada.",
    caption: "Muita gente acha que não há como provar. Link na bio.",
    slides: [
      { role: "gancho", title: "Sem cartão de ponto, a hora extra ainda pode ser provada." },
      {
        role: "ponto",
        title: "Quem controla o horário",
        figure: { value: "20 empregados", caption: "a partir de", source: "CLT, art. 74, § 2º" },
      },
      { role: "ponto", title: "O prazo", figure: { value: "2 anos", caption: "depois da saída" } },
      {
        role: "ponto",
        title: "O que serve de prova",
        cards: [{ title: "Mensagens" }, { title: "Garantimos a vitória" }],
      },
      { role: "chamada", label: "Salve", title: "Salve para consultar depois" },
    ],
  });
  assert.deepEqual(
    check.findings.map((finding) => `${finding.where}:${finding.code}`),
    ["legenda:call", "slide 3:source", "slide 4:promise"],
  );
});

test("the lines of the check a lawyer reads, in order, with what each found", () => {
  const lines = publicityLines(checkPublicity("Honorários só no final. Link na bio.", { kind: "caption" }).findings);
  assert.deepEqual(
    lines.map((line) => [line.key, line.findings.length]),
    [
      ["valores", 1],
      ["persuasao", 0],
      ["chamado", 0],
      ["resultados", 0],
      ["promessa", 0],
      ["fontes", 0],
      ["chamada", 1],
    ],
  );
});
