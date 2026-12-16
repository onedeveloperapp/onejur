import { describe, expect, it } from "vitest";

import {
  ART_SMALLEST,
  type ArtFrame,
  type ArtOp,
  artSafeArea,
  type ArtSlide,
  layoutSlide,
  type Measure,
  wrapText,
} from "./art-layout.ts";
import { artTheme } from "./art-theme.ts";

/** A stand-in for a canvas: every letter as wide as half its size, plus its tracking. */
const measure: Measure = (text, font) => text.length * font.size * (0.5 + font.tracking);

const frame = (over: Partial<ArtFrame> = {}): ArtFrame => ({
  format: "carrossel",
  ratio: "4:5",
  index: 0,
  total: 5,
  theme: artTheme("#7a2e3a", null),
  firmName: "Escritório Exemplo Advocacia",
  logo: null,
  ...over,
});

const texts = (ops: ArtOp[]) => ops.flatMap((op) => (op.kind === "text" ? [op] : []));

const gancho: ArtSlide = {
  role: "gancho",
  title: "Defeito\ntem prazo.",
  lines: ["30 dias: o que acaba logo.", "90 dias: o que dura."],
};

describe("the safe area of a slide", () => {
  it("keeps the margin and the feed's corners in a carousel", () => {
    const safe = artSafeArea("carrossel", "4:5");
    expect(safe).toMatchObject({ x: 72, y: 80, right: 1008, bottom: 1250, width: 1080, height: 1350 });
  });

  it("keeps a story's bars", () => {
    const safe = artSafeArea("story", "9:16");
    expect(safe).toMatchObject({ x: 72, y: 250, right: 1008, bottom: 1580, height: 1920 });
  });
});

describe("a slide laid out", () => {
  it("draws a gancho with its first line in the highlight, a rule and the body, and fits", () => {
    const theme = artTheme("#7a2e3a", null);
    const laid = layoutSlide(gancho, frame({ theme }), measure);
    expect(laid.problems).toEqual([]);
    const words = texts(laid.ops);
    expect(words[0]).toMatchObject({ text: "Defeito", color: theme.accent, y: 176 });
    expect(words[1]).toMatchObject({ text: "tem prazo.", color: theme.ink });
    expect(laid.ops.some((op) => op.kind === "rect" && op.w === 180 && op.color === theme.accent)).toBe(true);
    expect(words.every((op) => op.font.size >= ART_SMALLEST)).toBe(true);
  });

  it("puts the dots and the swipe hint on every slide but the last, and the firm's mark on the last", () => {
    const first = layoutSlide(gancho, frame(), measure);
    expect(first.ops.some((op) => op.kind === "chevron")).toBe(true);
    expect(texts(first.ops).some((op) => op.text.includes("Escritório"))).toBe(false);
    const chamada: ArtSlide = {
      role: "chamada",
      label: "Salve",
      title: "Salve para\nquando precisar.",
      lines: ["Compartilhe com quem comprou algo."],
    };
    const last = layoutSlide(chamada, frame({ index: 4 }), measure);
    expect(last.problems).toEqual([]);
    expect(last.ops.some((op) => op.kind === "chevron")).toBe(false);
    expect(texts(last.ops).some((op) => op.text === "Escritório Exemplo Advocacia")).toBe(true);
    expect(texts(last.ops).some((op) => op.text === "SALVE" && op.anchor === "center")).toBe(true);
    // The dots go to the right of the line, short of the corner of the sound.
    const dots = last.ops.filter((op) => op.kind === "rect" && op.h === 10);
    expect(dots).toHaveLength(5);
    expect(Math.max(...dots.map((op) => (op.kind === "rect" ? op.x + op.w : 0)))).toBeLessThan(980);
  });

  it("draws the logo where the firm gave one, on a plate where it would not read on the ground", () => {
    const night = artTheme("#7a2e3a", "escuro");
    const dark = layoutSlide(
      gancho,
      frame({ format: "post", total: 1, theme: night, logo: { width: 400, height: 120, luminance: 0.01 } }),
      measure,
    );
    const logo = dark.ops.find((op) => op.kind === "logo");
    expect(logo).toMatchObject({ h: 72, w: 240 });
    expect(dark.ops.some((op) => op.kind === "rect" && op.color === "#ffffff")).toBe(true);
    const light = layoutSlide(
      gancho,
      frame({ format: "post", total: 1, logo: { width: 400, height: 120, luminance: 0.01 } }),
      measure,
    );
    expect(light.ops.some((op) => op.kind === "rect" && op.color === "#ffffff")).toBe(false);
  });

  it("lays out a ponto's cards with their numbers, a figure with its source, and fits", () => {
    const ponto: ArtSlide = {
      role: "ponto",
      label: "O que diz a lei",
      title: "Dois prazos",
      cards: [
        { title: "30", text: "Comida, cosmético, flores" },
        { title: "90", text: "Geladeira, celular, sofá" },
      ],
      lines: ["Contados da entrega."],
      figure: { source: "Código de Defesa do Consumidor, art. 26" },
    };
    const laid = layoutSlide(ponto, frame({ index: 1 }), measure);
    expect(laid.problems).toEqual([]);
    const words = texts(laid.ops).map((op) => op.text);
    expect(words).toEqual(
      expect.arrayContaining(["O QUE DIZ A LEI", "Dois prazos", "30", "90", "Comida, cosmético, flores"]),
    );
    expect(words.at(-1)).toMatch(/26$/);
  });

  it("starts every card's text on one column, beside the widest card title", () => {
    // The first art drawn on OneJur's server (2026-12-08): each card's text started beside its own title.
    const ponto: ArtSlide = {
      role: "ponto",
      title: "O que a companhia deve",
      cards: [
        { title: "Hotel", text: "A noite de espera" },
        { title: "Comida", text: "Depois de duas horas" },
        { title: "Trajeto", text: "Até o aeroporto" },
      ],
    };
    const laid = layoutSlide(ponto, frame({ index: 2 }), measure);
    expect(laid.problems).toEqual([]);
    const starts = texts(laid.ops)
      .filter((op) => ponto.cards!.some((card) => card?.text === op.text))
      .map((op) => op.x);
    expect(starts).toHaveLength(3);
    expect(new Set(starts).size).toBe(1);
    // Beside "Trajeto", the widest: 72 + 40 + 7 letters of 60 px at half their size less 0.02 + 40.
    expect(starts[0]).toBeCloseTo(72 + 40 + 7 * 60 * 0.48 + 40);
  });

  it("says a title of more than three lines, never makes its letter smaller", () => {
    const long: ArtSlide = { role: "gancho", title: "Comprou um produto que veio com defeito de fábrica e agora" };
    const laid = layoutSlide(long, frame(), measure);
    expect(laid.problems).toContain("titulo_linhas");
    expect(texts(laid.ops)[0]!.font.size).toBe(176);
  });

  it("says a block that runs past the bottom line", () => {
    const tall: ArtSlide = {
      role: "ponto",
      title: "Guarde as provas",
      cards: [{ text: "A nota fiscal." }, { text: "Fotos do defeito." }, { text: "O protocolo da loja." }],
      lines: ["Uma linha.", "Outra linha.", "Mais uma linha.", "E outra.", "E a última."],
    };
    expect(layoutSlide(tall, frame({ index: 2 }), measure).problems).toContain("fora_da_margem");
  });

  it("says a label that takes a second line, which would run over the title", () => {
    const one = layoutSlide({ ...gancho, label: "Direito do consumidor" }, frame(), measure);
    expect(one.problems).toEqual([]);
    const two = layoutSlide({ ...gancho, label: "Direito do consumidor e das relações de consumo" }, frame(), measure);
    expect(two.problems).toContain("fora_da_margem");
  });

  it("says a word wider than the slide", () => {
    const wide: ArtSlide = { role: "ponto", title: "Inconstitucionalissimamente" };
    expect(layoutSlide(wide, frame({ index: 2 }), measure).problems).toContain("fora_da_margem");
  });

  it("keeps a story's text above the reply bar", () => {
    const story = layoutSlide(gancho, frame({ format: "story", ratio: "9:16", total: 1 }), measure);
    expect(story.problems).toEqual([]);
    expect(texts(story.ops)[0]!.y).toBe(346);
    expect(story.height).toBe(1920);
  });
});

describe("a text broken into lines", () => {
  it("breaks word by word, and keeps a line the writer gave", () => {
    const font = { size: 100, weight: 800 as const, tracking: 0 };
    expect(wrapText("Defeito\ntem prazo.", 1000, font, measure)).toEqual(["Defeito", "tem prazo."]);
    expect(wrapText("um dois tres quatro", 500, font, measure)).toEqual(["um dois", "tres", "quatro"]);
  });

  it("never leaves a cited number alone on a line, and joins nothing else", () => {
    const font = { size: 100, weight: 500 as const, tracking: 0 };
    // "Resolução 400, art." is 19 letters, 950 px: alone it fits, with "27." it would not.
    expect(wrapText("Resolução 400, art. 27.", 1000, font, measure)).toEqual(["Resolução 400,", "art. 27."]);
    expect(wrapText("Veja a Lei nº 14.034", 700, font, measure)).toEqual(["Veja a", "Lei nº 14.034"]);
    expect(wrapText("o § 1º diz", 250, font, measure)).toEqual(["o", "§ 1º", "diz"]);
    expect(wrapText("a lei diz que no voo", 350, font, measure)).toEqual(["a lei", "diz que", "no voo"]);
  });
});
