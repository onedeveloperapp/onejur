import { describe, expect, it } from "vitest";

import type { ContentSlide } from "@onejur/rules/conteudo";
import { artWidths } from "./art-widths.ts";
import { artOverLines, fitFrame, fitLines, slidesOver } from "./content-fit.ts";

const measure = artWidths();

const slide = (over: Partial<ContentSlide>): ContentSlide => ({
  role: "ponto",
  label: "",
  title: "Quando há assistência",
  lines: [],
  cards: [],
  figure: null,
  ...over,
});

// The walk firm's carousel (invented firm, 2026-12-08): the cover the Artes refused twice, and the slides they drew.
const cover = slide({
  role: "gancho",
  label: "CANCELAMENTO",
  title: "Voo cancelado?",
  lines: [
    "Se a companhia cancelou seu voo, a regra da ANAC prevê alguns direitos.",
    "Veja o que a lei diz sobre hotel e reembolso.",
  ],
});
const drawn: ContentSlide[] = [
  slide({
    role: "gancho",
    label: "CANCELAMENTO",
    title: "Cancelou o voo?",
    lines: ["Veja o que a Resolução ANAC 400/2016 prevê sobre hotel e reembolso."],
  }),
  slide({
    label: "ASSISTÊNCIA",
    lines: [
      "A partir de 4 horas de espera, a companhia deve oferecer hospedagem quando houver pernoite.",
      "Resolução ANAC 400/2016.",
    ],
  }),
  slide({
    label: "ASSISTÊNCIA",
    title: "O que é oferecido",
    cards: [
      { title: "Hotel", text: "Hospedagem quando houver pernoite." },
      { title: "Comida", text: "Alimentação conforme a espera." },
      { title: "Trajeto", text: "Transporte até o hotel e a volta." },
    ],
  }),
  slide({
    label: "REEMBOLSO",
    title: "Reembolso ou outra opção",
    lines: ["Você escolhe entre reembolso integral, reacomodação ou outra modalidade."],
  }),
  slide({
    role: "chamada",
    label: "SALVE",
    title: "Guarde esta regra",
    lines: ["Salve este post para consultar quando precisar."],
  }),
];
const frame = fitFrame("carrossel", "instagram", "Escritório Teste", false)!;

describe("fitFrame", () => {
  it("gives the ratio record_content_work gives (0389): a story 9:16, LinkedIn 1:1, else 4:5", () => {
    expect(fitFrame("story", "instagram", "F", false)?.ratio).toBe("9:16");
    expect(fitFrame("carrossel", "linkedin", "F", false)?.ratio).toBe("1:1");
    expect(fitFrame("post", "instagram", "F", true)).toEqual({
      format: "post",
      ratio: "4:5",
      firmName: "F",
      hasLogo: true,
    });
    expect(fitFrame("reel", "instagram", "F", false)).toBeNull();
    expect(fitFrame(null, "instagram", "F", false)).toBeNull();
  });
});

describe("slidesOver", () => {
  it("finds the word of the cover's title the Artes could not fit, and nothing in the body", () => {
    expect(slidesOver([cover, ...drawn.slice(1)], frame, measure)).toEqual([
      { index: 1, part: "palavra", word: "cancelado?" },
    ]);
  });

  it("finds nothing in the carousel the Artes drew", () => {
    expect(slidesOver(drawn, frame, measure)).toEqual([]);
  });

  it("says how many characters of a body fit, when the body passes the end", () => {
    const long = slide({
      lines: [
        "Quando o voo atrasa mais de quatro horas, a companhia deve oferecer hospedagem e transporte. "
          .repeat(4)
          .trim(),
      ],
    });
    const [miss] = slidesOver([cover, long], frame, measure).filter((item) => item.index === 2);
    const has = long.lines[0]!.length;
    expect(miss).toMatchObject({ index: 2, part: "texto", has });
    expect(miss?.part === "texto" && miss.fits > 80 && miss.fits < has).toBe(true);
  });

  it("finds a title of more lines than it has, a label of two lines, and card texts too long", () => {
    const misses = slidesOver(
      [
        slide({ title: "Quando a companhia aérea cancela o seu voo sem aviso prévio nenhum" }),
        slide({ label: "Assistência material ao passageiro" }),
        slide({
          title: "O que é oferecido",
          cards: [
            { title: "Hotel", text: "Hospedagem num hotel perto do aeroporto, com transporte de ida e volta pago." },
            { title: "Comida", text: "Alimentação." },
          ],
        }),
      ],
      frame,
      measure,
    );
    expect(misses.map((miss) => miss.part)).toEqual(["titulo", "label", "cartoes"]);
    const cards = misses[2];
    expect(cards?.part === "cartoes" && cards.fits > 20 && cards.fits < cards.has).toBe(true);
  });

  it("leaves less room on the last slide under a logo than under the firm's name, never more", () => {
    const call = (text: string) => [
      cover,
      slide({ role: "chamada", label: "SALVE", title: "Guarde esta regra para o seu próximo voo", lines: [text] }),
    ];
    const text =
      "Salve este post e compartilhe com quem viaja. Siga o escritório para saber mais sobre os seus direitos de passageiro.";
    const named = slidesOver(call(text), frame, measure).find((miss) => miss.index === 2);
    const logo = slidesOver(call(text), { ...frame, hasLogo: true }, measure).find((miss) => miss.index === 2);
    const room = (miss: typeof named) => (miss?.part === "texto" ? miss.fits : text.length);
    expect(room(logo)).toBeLessThanOrEqual(room(named));
  });
});

describe("fitLines", () => {
  it("tells the AI the part and the size it must come under, with no dash or exclamation mark", () => {
    const lines = fitLines([
      { index: 1, part: "palavra", word: "cancelado?" },
      { index: 2, part: "texto", has: 180, fits: 120 },
      { index: 3, part: "texto", has: 40, fits: 0 },
    ]);
    expect(lines[0]).toContain('"cancelado?"');
    expect(lines[1]).toContain("até 120 caracteres");
    expect(lines[1]).toContain("tem 180");
    expect(lines[2]).toContain("Deixe lines vazio");
    for (const line of lines) expect(line).not.toMatch(/[—–!]/);
  });
});

describe("artOverLines", () => {
  it("adds, to what the measure finds, each slide only the art found, in words, once", () => {
    const lines = artOverLines(
      [
        { index: 1, reason: "fora_da_margem" },
        { index: 2, reason: "titulo_linhas" },
        { index: 2, reason: "titulo_linhas" },
        { index: 3, reason: "texto_barrado", code: "persuasive" },
        { index: 0, reason: "titulo_linhas" },
        { index: 4, reason: "grande" },
      ],
      [{ index: 1, part: "titulo", has: 40 }],
    );
    expect(lines).toHaveLength(3);
    expect(lines[0]).toContain("- slide 1:");
    expect(lines[1]).toBe("- slide 2: o título passou de três linhas na arte. Encurte o título.");
    expect(lines[2]).toContain("regra da OAB");
    expect(artOverLines(null, [])).toEqual([]);
    for (const line of lines) expect(line).not.toMatch(/[—–!]/);
  });
});
