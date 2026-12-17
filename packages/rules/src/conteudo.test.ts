import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  artDayOf,
  captionOf,
  checkPauta,
  contentWeekDays,
  keepRules,
  linkFitsNetwork,
  pautaOf,
  planWeek,
  ratioOf,
  readingPointsOf,
  recordedPauta,
  requestBounds,
  requestDay,
  requestDayFits,
  requestLine,
  requestTitle,
  themesOf,
  topicKey,
} from "./conteudo.ts";

const slide = (role: string, title: string, extra: Record<string, unknown> = {}) => ({
  role,
  label: "Hora extra",
  title,
  lines: [],
  cards: [],
  figure: null,
  ...extra,
});

describe("contentWeekDays", () => {
  it("gives each count of pieces a week its fixed days", () => {
    assert.deepEqual(contentWeekDays(1), [2]);
    assert.deepEqual(contentWeekDays(3), [1, 3, 5]);
    assert.deepEqual(contentWeekDays(4), [1, 2, 4, 5]);
    assert.deepEqual(contentWeekDays(7), [1, 2, 3, 4, 5, 6, 7]);
  });

  it("keeps a count out of range within one and seven", () => {
    assert.deepEqual(contentWeekDays(0), [2]);
    assert.deepEqual(contentWeekDays(12), [1, 2, 3, 4, 5, 6, 7]);
    assert.deepEqual(contentWeekDays(Number.NaN), [1, 3, 5]);
  });
});

describe("planWeek", () => {
  // 2099-03-02 is a Monday.
  const ideas = ["a", "b", "c", "d", "e", "f", "g", "h"].map((id) => ({ id }));

  it("fills the pattern's days from two days on, the most asked first", () => {
    const slots = planWeek({ today: "2099-03-02", perWeek: 3, networks: ["instagram"], taken: [], ideas });
    assert.deepEqual(
      slots.map((slot) => [slot.id, slot.day, slot.network]),
      [
        ["a", "2099-03-04", "instagram"],
        ["b", "2099-03-06", "instagram"],
        ["c", "2099-03-09", "instagram"],
        ["d", "2099-03-11", "instagram"],
        ["e", "2099-03-13", "instagram"],
        ["f", "2099-03-16", "instagram"],
      ],
    );
  });

  it("takes LinkedIn on the second and fourth days of the pattern when the firm has both", () => {
    // 2099-03-01 is a Sunday: Tuesday is the pattern's second day, Thursday its third, Friday its fourth.
    const slots = planWeek({ today: "2099-03-01", perWeek: 4, networks: ["linkedin", "instagram"], taken: [], ideas });
    assert.deepEqual(
      slots.slice(0, 4).map((slot) => [slot.day, slot.network]),
      [
        ["2099-03-03", "linkedin"],
        ["2099-03-05", "instagram"],
        ["2099-03-06", "linkedin"],
        ["2099-03-09", "instagram"],
      ],
    );
  });

  it("leaves a day that holds a piece as it is, and stops when the ideas end", () => {
    const slots = planWeek({
      today: "2099-03-02",
      perWeek: 3,
      networks: ["linkedin"],
      taken: ["2099-03-04"],
      ideas: ideas.slice(0, 2),
    });
    assert.deepEqual(
      slots.map((slot) => [slot.id, slot.day, slot.network]),
      [
        ["a", "2099-03-06", "linkedin"],
        ["b", "2099-03-09", "linkedin"],
      ],
    );
  });

  it("plans nothing for a firm with no network", () => {
    assert.deepEqual(planWeek({ today: "2099-03-02", perWeek: 3, networks: [], taken: [], ideas }), []);
  });
});

describe("artDayOf, ratioOf and linkFitsNetwork", () => {
  it("takes a piece to its art five days before its day", () => {
    assert.equal(artDayOf("2099-12-14"), "2099-12-09");
    assert.equal(artDayOf("2100-01-02"), "2099-12-28");
  });

  it("draws a story tall, LinkedIn square and the rest 4:5", () => {
    assert.equal(ratioOf("story", "instagram"), "9:16");
    assert.equal(ratioOf("carrossel", "linkedin"), "1:1");
    assert.equal(ratioOf("post", "instagram"), "4:5");
  });

  it("takes a link of the piece's network only", () => {
    assert.equal(linkFitsNetwork("https://www.instagram.com/p/abc123/", "instagram"), true);
    assert.equal(linkFitsNetwork("https://instagram.com.evil.example/p/1", "instagram"), false);
    assert.equal(linkFitsNetwork("http://www.instagram.com/p/abc123/", "instagram"), false);
    assert.equal(linkFitsNetwork("https://www.linkedin.com/posts/lima_123", "linkedin"), true);
    assert.equal(linkFitsNetwork("https://www.linkedin.com/posts/lima_123", "instagram"), false);
    assert.equal(linkFitsNetwork("https://www.instagram.com/p/a b", "instagram"), false);
    assert.equal(linkFitsNetwork("https://www.instagram.com/p/1", null), false);
  });
});

describe("keepRules and topicKey", () => {
  it("keeps a text within the copy rules", () => {
    assert.equal(keepRules("Atraso — e agora!  Veja ✈️ aqui ."), "Atraso, e agora. Veja aqui.");
  });

  it("finds a subject again by its words, whatever their accents", () => {
    assert.equal(topicKey("Férias Vencidas: o que fazer?"), "ferias-vencidas-o-que-fazer");
  });
});

describe("themesOf", () => {
  it("keeps the subjects within the copy rules, with a key OneJur can find again", () => {
    const themes = themesOf({
      temas: [
        {
          titulo: "Hora extra sem ponto — como provar!",
          chave: "Hora Extra sem Ponto",
          perguntas: 7,
          exemplos: ["Não tenho cartão de ponto, consigo provar?", "curta"],
          de: "atendimento",
          ideia: "c7b1f0a2-1111-4aaa-8bbb-123456789abc",
        },
        { titulo: "x", chave: "x", perguntas: 1, exemplos: [], de: "atendimento", ideia: null },
      ],
    })!;
    assert.equal(themes.length, 1);
    assert.deepEqual(themes[0], {
      titulo: "Hora extra sem ponto, como provar.",
      chave: "hora-extra-sem-ponto",
      perguntas: 7,
      exemplos: ["Não tenho cartão de ponto, consigo provar?"],
      de: "atendimento",
      ideia: "c7b1f0a2-1111-4aaa-8bbb-123456789abc",
    });
  });

  it("keeps no number nor address of a person in an example", () => {
    const themes = themesOf({
      temas: [
        {
          titulo: "Voo cancelado",
          chave: "voo-cancelado",
          perguntas: 2,
          exemplos: ["Meu CPF é 123.456.789-09, o voo foi cancelado", "escreva para joana@exemplo.com.br sobre o voo"],
          de: "atendimento",
        },
      ],
    })!;
    assert.deepEqual(themes[0]!.exemplos, ["Meu CPF é, o voo foi cancelado", "escreva para sobre o voo"]);
  });

  it("takes at most three subjects of the script nobody asked, and no idea that is no id", () => {
    const themes = themesOf({
      temas: Array.from({ length: 5 }, (_, i) => ({
        titulo: `Férias vencidas ${i}`,
        chave: `ferias-${i}`,
        perguntas: 0,
        exemplos: [],
        de: "roteiro",
        ideia: "not-an-id",
      })),
    })!;
    assert.equal(themes.length, 3);
    assert.ok(themes.every((theme) => theme.ideia === null));
  });

  it("answers null for an answer that is none", () => {
    assert.equal(themesOf(null), null);
    assert.equal(themesOf({ assuntos: [] }), null);
  });
});

describe("pautaOf", () => {
  const pauta = (over: Record<string, unknown> = {}) => ({
    formato: "carrossel",
    gancho: "Sem cartão de ponto, a hora extra ainda pode ser provada.",
    tipo_gancho: "erro comum",
    legenda:
      "Sem cartão de ponto, a hora extra ainda pode ser provada.\n\nA lei aceita outras provas — testemunhas!\nSalve.",
    slides: [
      slide("gancho", "Sem ponto, ainda há prova"),
      slide("chamada", "Salve para consultar", { label: "SALVE DEPOIS JÁ" }),
    ],
    trocas: [],
    ...over,
  });

  it("takes only the format a person asked for (MK-082)", () => {
    assert.equal(pautaOf(pauta(), "instagram", "carrossel")?.formato, "carrossel");
    assert.equal(pautaOf(pauta(), "instagram", "story"), null);
    const one = pauta({ formato: "story", slides: [slide("gancho", "Sem ponto, ainda há prova")] });
    assert.equal(pautaOf(one, "instagram", "story")?.formato, "story");
    assert.equal(pautaOf(one, "instagram", "post"), null);
    assert.equal(pautaOf(one, "instagram", null)?.formato, "story");
  });

  it("keeps the caption's paragraphs and the copy rules", () => {
    const read = pautaOf(pauta(), "instagram")!;
    assert.equal(
      read.legenda,
      "Sem cartão de ponto, a hora extra ainda pode ser provada.\nA lei aceita outras provas, testemunhas.\nSalve.",
    );
    assert.equal(read.slides[1]!.label, "SALVE DEPOIS JÁ");
    assert.ok(read.slides[1]!.label.length <= 16);
  });

  it("keeps every swap the lawyer must see, a cut one included, and none with nothing it swapped", () => {
    const read = pautaOf(
      pauta({
        trocas: [
          { de: "Somos especialistas.", para: "" },
          { de: "o melhor", para: "um" },
          { de: "", para: "nada" },
        ],
      }),
      "instagram",
    )!;
    assert.deepEqual(read.trocas, [
      { de: "Somos especialistas.", para: "" },
      { de: "o melhor", para: "um" },
    ]);
  });

  it("draws a post or a story of more than one slide as a carousel", () => {
    assert.equal(pautaOf(pauta({ formato: "post" }), "instagram")!.formato, "carrossel");
    assert.equal(pautaOf(pauta({ formato: "story" }), "instagram")!.formato, "carrossel");
    assert.equal(
      pautaOf(pauta({ formato: "post", slides: [slide("gancho", "Sem ponto")] }), "linkedin")!.formato,
      "post",
    );
  });

  it("keeps the shape the Artes draw", () => {
    const many = Array.from({ length: 14 }, (_, i) =>
      slide("ponto", `Ponto ${i}`, {
        lines: ["um", "dois", "três", "quatro"],
        cards: [1, 2, 3, 4].map((n) => ({ title: `Cartão ${n}`, text: "texto" })),
        figure: { value: "50%", caption: "a mais por hora", source: "CLT, art. 59" },
      }),
    );
    const read = pautaOf(pauta({ slides: many }), "instagram")!;
    assert.equal(read.slides.length, 10);
    assert.equal(read.slides[0]!.lines.length, 3);
    assert.equal(read.slides[0]!.cards.length, 3);
    assert.deepEqual(read.slides[0]!.figure, { value: "50%", caption: "a mais por hora", source: "CLT, art. 59" });
  });

  it("answers null for a pauta that is none", () => {
    assert.equal(pautaOf(pauta({ formato: "story" }), "linkedin"), null);
    assert.equal(pautaOf(pauta({ formato: "reels" }), "instagram"), null);
    assert.equal(pautaOf(pauta({ slides: [] }), "instagram"), null);
    assert.equal(pautaOf(pauta({ gancho: "" }), "instagram"), null);
    assert.equal(pautaOf(pauta({ slides: [{ role: "outro", title: "x" }] }), "instagram"), null);
  });
});

describe("captionOf and readingPointsOf", () => {
  it("drops the empty paragraphs", () => {
    assert.equal(captionOf("Um.\r\n\r\n\nDois!"), "Um.\nDois.");
  });

  it("reads what the AI pointed to", () => {
    assert.deepEqual(
      readingPointsOf({ pontos: [{ trecho: "o melhor escritório", motivo: "autoengrandecimento" }, { trecho: "" }] }),
      [{ trecho: "o melhor escritório", motivo: "autoengrandecimento" }],
    );
    assert.equal(readingPointsOf({ points: [] }), null);
  });
});

describe("checkPauta and recordedPauta", () => {
  const pautaWith = (legenda: string) =>
    pautaOf(
      {
        formato: "post",
        gancho: "Hora extra sem ponto ainda pode ser provada.",
        tipo_gancho: "erro comum",
        legenda,
        slides: [slide("gancho", "Sem ponto, ainda há prova")],
        trocas: [],
      },
      "instagram",
    )!;

  it("finds nothing in a pauta that only informs", () => {
    assert.deepEqual(checkPauta(pautaWith("A lei aceita testemunhas e mensagens. Salve para consultar depois.")), []);
  });

  it("records the rule's findings in the texts, what OneJur swapped and the AI's reading", () => {
    const recorded = recordedPauta(
      pautaWith("Consulta com honorários a combinar. Salve para consultar depois."),
      [{ de: "o melhor", para: "um" }],
      null,
    );
    assert.equal(recorded.formato, "post");
    assert.equal(recorded.tipo_gancho, "erro comum");
    const check = recorded.check as {
      version: string;
      findings: { code: string; where: string }[];
      swapped: unknown[];
      ai: unknown;
    };
    assert.equal(check.version, "publicidade-v1");
    assert.ok(check.findings.some((finding) => finding.code === "price" && finding.where === "legenda"));
    assert.deepEqual(check.swapped, [{ de: "o melhor", para: "um" }]);
    assert.equal(check.ai, null);
    assert.deepEqual(
      (recordedPauta(pautaWith("A lei aceita testemunhas. Salve."), [], []).check as { ai: unknown }).ai,
      { pontos: [] },
    );
  });
});

describe("a piece a person asks for (MK-082)", () => {
  // 2099-03-02 is a Monday.
  it("proposes the first free weekday from two days on", () => {
    assert.equal(requestDay("2099-03-02", [], 3), "2099-03-04");
    assert.equal(requestDay("2099-03-02", ["2099-03-04", "2099-03-05"], 3), "2099-03-06");
    // Thursday: the weekend is skipped unless the firm publishes on it.
    assert.equal(requestDay("2099-03-05", [], 3), "2099-03-09");
    assert.equal(requestDay("2099-03-05", [], 6), "2099-03-07");
  });

  it("proposes nothing when every day of the 60 is taken", () => {
    const taken = Array.from({ length: 61 }, (_, plus) => {
      const at = new Date("2099-03-02T12:00:00Z");
      at.setUTCDate(at.getUTCDate() + plus);
      return at.toISOString().slice(0, 10);
    });
    assert.equal(requestDay("2099-03-02", taken, 7), null);
  });

  it("takes a day from tomorrow to 60 days ahead, free", () => {
    assert.equal(requestDayFits("2099-03-03", "2099-03-02", []), true);
    assert.equal(requestDayFits("2099-03-02", "2099-03-02", []), false);
    assert.equal(requestDayFits("2099-05-01", "2099-03-02", []), true);
    assert.equal(requestDayFits("2099-05-02", "2099-03-02", []), false);
    assert.equal(requestDayFits("2099-03-03", "2099-03-02", ["2099-03-03"]), false);
    assert.equal(requestDayFits("amanhã", "2099-03-02", []), false);
    assert.deepEqual(requestBounds("2099-03-02"), { first: "2099-03-03", last: "2099-05-01" });
  });

  it("keeps the words on one line and takes the first sentence as the title", () => {
    assert.equal(requestLine("  Um carrossel\nsobre o prazo  "), "Um carrossel sobre o prazo");
    assert.equal(
      requestTitle("Um carrossel sobre o prazo de reclamar da bagagem extraviada. Cite o CDC."),
      "Um carrossel sobre o prazo de reclamar da bagagem extraviada.",
    );
    assert.equal(requestTitle("O que muda nas férias, com exemplos:"), "O que muda nas férias, com exemplos");
    const long = `Explique ${"o direito de quem trabalha aos domingos ".repeat(6)}`;
    const title = requestTitle(long);
    assert.ok(title.length <= 140);
    assert.ok(long.startsWith(title));
    assert.ok(!title.endsWith(" "));
  });
});
