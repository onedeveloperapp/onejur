import { describe, expect, it } from "vitest";
import {
  correctExtra,
  doubtsOf,
  firstExtra,
  nothingToRead,
  pautaRequest,
  pieceText,
  questionsOf,
  readingRequest,
  slidesNow,
  shortenExtra,
  topicsRequest,
  type TopicsTarget,
  type WriteTarget,
} from "./conteudo.ts";

const ORG = "00000000-0000-4000-8000-000000000001";

function topics(over: Partial<TopicsTarget> = {}): TopicsTarget {
  return {
    org_id: ORG,
    area: "Trabalhista",
    period_from: "2099-02-01",
    period_to: "2099-03-02",
    conversations: 2,
    questions: [],
    doubts: null,
    ideas: [],
    ...over,
  };
}

function piece(over: Partial<WriteTarget> = {}): WriteTarget {
  return {
    org_id: ORG,
    work: "write",
    work_at: "2099-03-01T09:00:00Z",
    area: "Trabalhista",
    title: "Horas extras sem registro de ponto: como provar",
    asked: 4,
    examples: ["Trabalhei sem bater ponto, como provo a hora extra?"],
    network: "instagram",
    format: null,
    request: null,
    format_asked: null,
    planned_on: "2099-03-05",
    hook: null,
    caption: null,
    slides: [],
    change_note: null,
    shorten: null,
    firm: "Escritório Exemplo",
    has_logo: false,
    profile: null,
    ...over,
  };
}

const SLIDE = {
  role: "gancho",
  label: "HORAS EXTRAS",
  title: "Sem ponto, sem prova?",
  lines: [],
  cards: [],
  figure: null,
};

describe("the reading of an area", () => {
  it("masks every identifier before the model reads a question, and drops what is too short to ask", () => {
    const read = questionsOf(
      topics({ questions: ["Meu CPF é 529.982.247-25, tenho direito à hora extra?", "oi", null, "   ok    "] }),
    );
    expect(read).toHaveLength(1);
    expect(read[0]).not.toContain("529.982.247-25");
    expect(read[0]).toContain("hora extra");
  });

  it("keeps each question to 280 characters and the reading to 300 questions", () => {
    const long = "Tenho direito a horas extras ".repeat(20);
    const read = questionsOf(topics({ questions: Array.from({ length: 320 }, () => long) }));
    expect(read).toHaveLength(300);
    expect(read.every((question) => question.length <= 280)).toBe(true);
  });

  it("has nothing to read with no question and no doubt in the script, and asks no AI then", () => {
    expect(nothingToRead(topics())).toBe(true);
    expect(nothingToRead(topics({ doubts: "  " }))).toBe(true);
    expect(nothingToRead(topics({ doubts: "Como funciona a guarda compartilhada." }))).toBe(false);
    expect(doubtsOf(topics({ doubts: "x".repeat(5000) }))).toHaveLength(4000);
  });

  it("gives the model the area, the days, the questions, the script and the ideas the area has", () => {
    const request = topicsRequest(
      topics({
        questions: ["A empresa não tinha relógio de ponto, tenho direito às horas extras?"],
        ideas: [{ id: "6f1c2a52-8c4e-4d7a-9b1e-2a6f0c3d5e71", titulo: "Horas extras", chave: "hora-extra" }],
      }),
    );
    expect(request.input).toEqual({ area: "Trabalhista", de: "2099-02-01", ate: "2099-03-02", mensagens: 1 });
    expect(request.content).toContain("Área: Trabalhista.");
    expect(request.content).toContain("- A empresa não tinha relógio de ponto");
    expect(request.content).toContain("Dúvidas que o roteiro da área já responde:\nnenhuma");
    expect(request.content).toContain('"chave":"hora-extra"');
  });
});

describe("the writing of a piece", () => {
  it("reads back only the slides the database keeps whole", () => {
    expect(slidesNow(piece({ slides: [SLIDE, { role: "outro" }, null] }))).toHaveLength(1);
    expect(slidesNow(piece({ slides: "nada" }))).toEqual([]);
  });

  it("writes a piece a person asked for from their words, masked, in the format they chose (MK-082)", () => {
    const asked = piece({
      title: "Um story sobre o prazo de reclamar da bagagem extraviada.",
      request: "Um story sobre o prazo de reclamar da bagagem extraviada. O cliente 529.982.247-25 perguntou ontem",
      format_asked: "story",
      asked: 0,
      examples: [],
    });
    const request = pautaRequest(asked, "escrever", [], "1:1");
    expect(request.input).toMatchObject({ formato: "story", pedido: true });
    expect(request.content).toContain("Assunto: Um story sobre o prazo de reclamar da bagagem extraviada.\n");
    expect(request.content).toContain("Pedido de uma pessoa do escritório: Um story sobre o prazo");
    expect(request.content).not.toContain("529.982.247-25");
    expect(request.content).toContain("Formato pedido pelo escritório: story.");
    expect(request.content).not.toContain("Quantos perguntaram");
    expect(pautaRequest(piece(), "escrever", [], "1:1").input).not.toHaveProperty("formato");
  });

  it("keys each request by its mode and round, so an answer replayed for the same input never loops", () => {
    const first = pautaRequest(piece(), "escrever", [], "escrever");
    const again = pautaRequest(piece(), "corrigir", ["x"], "corrigir 1");
    expect(first.input).toMatchObject({ modo: "escrever", rede: "instagram", perguntas: 4, rodada: "escrever" });
    expect(again.input).toMatchObject({ modo: "corrigir", rodada: "corrigir 1" });
    expect(first.content.startsWith("Modo: escrever.")).toBe(true);
    expect(first.content).toContain("Perfil do escritório: ainda não aprovado");
    expect(first.content.endsWith("Devolva a peça com o objeto pedido.")).toBe(true);
  });

  it("masks the questions told as examples", () => {
    const request = pautaRequest(
      piece({ examples: ["Meu telefone é (62) 99999-0001, como provo?"] }),
      "escrever",
      [],
      "w",
    );
    expect(request.content).not.toContain("99999-0001");
  });

  it("starts a rewrite from the person's words and the piece now, and a shortening from what did not fit", () => {
    const now = { hook: "Sem ponto, sem prova?", caption: "Legenda", slides: [SLIDE] };
    const rewrite = firstExtra(piece({ ...now, work: "rewrite", change_note: "Troque a chamada" }), []);
    expect(rewrite[0]).toBe("O que a pessoa do escritório pediu: Troque a chamada");
    expect(rewrite.at(-1)).toContain('"gancho":"Sem ponto, sem prova?"');
    const shorten = firstExtra(piece({ ...now, work: "shorten" }), ["- slide 2: o título passa da margem"]);
    expect(shorten).toContain("- slide 2: o título passa da margem");
    expect(firstExtra(piece({ work: "shorten" }), [])[1]).toContain("encurte");
    expect(firstExtra(piece(), [])).toEqual([]);
  });

  it("says what the OAB's rule found, where and by which article, and what the art would not fit", () => {
    const pauta = { gancho: "Especialistas", legenda: "Somos especialistas", slides: [] };
    const extra = correctExtra([{ excerpt: "especialistas", where: "gancho", article: "art. 4º" }], pauta);
    expect(extra).toContain('- "especialistas" em gancho (art. 4º)');
    expect(extra.at(-1)).toBe(`A peça atual: ${pieceText(pauta)}`);
    expect(shortenExtra(["- slide 1"], pauta)[1]).toBe("- slide 1");
  });

  it("reads a pauta with its network and its texts only", () => {
    const request = readingRequest(piece({ network: "linkedin" }), { gancho: "G", legenda: "L", slides: [] });
    expect(request.input).toEqual({ assunto: "Horas extras sem registro de ponto: como provar", rede: "linkedin" });
    expect(request.content).toBe(
      'Rede: linkedin.\nA peça: {"gancho":"G","legenda":"L","slides":[]}\n\nDevolva os pontos com o objeto pedido.',
    );
  });
});
