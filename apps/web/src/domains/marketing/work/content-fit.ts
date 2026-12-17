import {
  ART_FORMATS,
  type ArtFormat,
  type ArtFrame,
  type ArtLogo,
  type ArtRatio,
  type ArtSlide,
  layoutSlide,
  type Measure,
} from "../views/art-layout.ts";
import { artTheme, luminance } from "../views/art-theme.ts";
import { type ContentNetwork, type ContentSlide, ratioOf } from "@onejur/rules/conteudo";

/**
 * Whether a pauta's slides fit the art, measured before the Artes are asked (2026-12-08): the same layout the Artes
 * draw with (`layoutSlide`) and a measure of their letter, so OneJur shortens with the AI at once and the Artes' three
 * rounds are kept for the drawing. In production the AI wrote "Voo cancelado?" under instructions that named that
 * very word as too wide for a cover; only a measure decides, and the AI is told exactly what did not fit.
 * The Artes stay the judge: what this says fits, they still lay out again.
 */

export type FitFrame = { format: ArtFormat; ratio: ArtRatio; firmName: string; hasLogo: boolean };

/** What did not fit in a slide (from 1), and how much of it would. */
export type SlideMiss =
  | { index: number; part: "palavra"; word: string }
  | { index: number; part: "titulo"; has: number }
  | { index: number; part: "label"; has: number }
  | { index: number; part: "texto"; has: number; fits: number }
  | { index: number; part: "cartoes"; has: number; fits: number }
  | { index: number; part: "figura"; has: number; fits: number }
  | { index: number; part: "slide" };

/** The art's frame of a piece, its ratio as the rule's (`ratioOf`): a story 9:16, LinkedIn 1:1, else 4:5. */
export function fitFrame(
  format: string | null | undefined,
  network: ContentNetwork | null | undefined,
  firmName: string,
  hasLogo: boolean,
): FitFrame | null {
  if (!format || !(ART_FORMATS as readonly string[]).includes(format)) return null;
  const ratio: ArtRatio = ratioOf(format as ArtFormat, network ?? null);
  return { format: format as ArtFormat, ratio, firmName, hasLogo };
}

// Colours do not move a thing on a slide; the mark does. With a logo, the tallest mark there is (a square logo on its
// plate), so a slide this says fits still fits under the firm's own logo.
const THEME = artTheme(null, "claro");
const LOGO: ArtLogo = { width: 1, height: 1, luminance: luminance(THEME.bg) };

const total = (texts: readonly string[]) => texts.reduce((sum, item) => sum + item.length, 0);

/** A text cut at its last whole word within `most` characters. */
function cutTo(text: string, most: number): string {
  if (text.length <= most) return text;
  const kept = text.slice(0, most + 1);
  const space = kept.lastIndexOf(" ");
  return (space > 0 ? kept.slice(0, space) : "").trimEnd();
}

/** Texts cut in order, so together they keep at most `most` characters. */
function cutAll(texts: readonly string[], most: number): string[] {
  let left = most;
  return texts
    .map((item) => {
      const kept = cutTo(item, Math.max(left, 0));
      left -= kept.length;
      return kept;
    })
    .filter(Boolean);
}

/** The most characters (0 to `has`) for which `fits` holds, searched by halves (fewer characters never fit less). */
function most(has: number, fits: (characters: number) => boolean): number {
  if (fits(has)) return has;
  let low = 0;
  let high = has;
  if (!fits(low)) return -1;
  while (high - low > 1) {
    const middle = Math.floor((low + high) / 2);
    if (fits(middle)) low = middle;
    else high = middle;
  }
  return low;
}

const asArt = (slide: ContentSlide): ArtSlide => ({
  role: slide.role,
  label: slide.label || null,
  title: slide.title,
  lines: slide.lines,
  cards: slide.cards,
  figure: slide.figure,
});

/** The slides of a pauta that the art would not fit, each with what did not and how much would. */
export function slidesOver(slides: readonly ContentSlide[], frame: FitFrame, measure: Measure): SlideMiss[] {
  const misses: SlideMiss[] = [];
  slides.forEach((slide, i) => {
    const artFrame: ArtFrame = {
      format: frame.format,
      ratio: frame.ratio,
      index: i,
      total: slides.length,
      theme: THEME,
      firmName: frame.firmName,
      logo: frame.hasLogo ? LOGO : null,
    };
    const over = (laid: ArtSlide) => layoutSlide(laid, artFrame, measure).problems.length > 0;
    const art = asArt(slide);
    if (!over(art)) return;
    const index = i + 1;
    const bare: ArtSlide = { role: art.role, label: null, title: art.title, lines: [], cards: [], figure: null };

    // The title first: a word wider than the line, or more lines than the title has.
    if (over(bare)) {
      const words = art.title.split(/\s+/).filter((word) => word && over({ ...bare, title: word }));
      if (words.length > 0) words.forEach((word) => misses.push({ index, part: "palavra", word }));
      else misses.push({ index, part: "titulo", has: art.title.length });
      return;
    }
    if (art.label && over({ ...bare, label: art.label })) {
      misses.push({ index, part: "label", has: art.label.length });
      return;
    }

    // Then what lies under the title: the cards and the figure as they are, then the body in the room they leave.
    const head: ArtSlide = { ...bare, label: art.label };
    const cards = slide.cards.filter((card) => card.title || card.text);
    if (cards.length > 0 && over({ ...head, cards })) {
      const widest = Math.max(...cards.map((card) => card.text.length));
      const fits = most(
        widest,
        (n) => !over({ ...head, cards: cards.map((card) => ({ ...card, text: cutTo(card.text, n) })) }),
      );
      misses.push({ index, part: "cartoes", has: widest, fits: Math.max(fits, 0) });
      return;
    }
    const figure = slide.figure;
    if (figure && over({ ...head, cards, figure })) {
      const texts = [figure.caption, figure.source];
      const fits = most(total(texts), (n) => {
        const [caption = "", source = ""] = cutAll(texts, n).concat(["", ""]);
        return !over({ ...head, cards, figure: { ...figure, caption, source } });
      });
      misses.push({ index, part: "figura", has: total(texts), fits: Math.max(fits, 0) });
      return;
    }
    const lines = slide.lines.filter(Boolean);
    if (lines.length > 0) {
      const above: ArtSlide = { ...head, cards, figure };
      const fits = most(total(lines), (n) => !over({ ...above, lines: cutAll(lines, n) }));
      misses.push({ index, part: "texto", has: total(lines), fits: Math.max(fits, 0) });
      return;
    }
    misses.push({ index, part: "slide" });
  });
  return misses;
}

/** What the AI is told of each slide that does not fit: the part, and the size it must come under. */
export function fitLines(misses: readonly SlideMiss[]): string[] {
  return misses.map((miss) => {
    const slide = `- slide ${miss.index}:`;
    switch (miss.part) {
      case "palavra":
        return `${slide} a palavra "${miss.word}" do título é mais larga que a linha da arte. Troque por uma palavra mais curta ou mude a frase.`;
      case "titulo":
        return `${slide} o título passa de três linhas (tem ${miss.has} caracteres). Encurte o título.`;
      case "label":
        return `${slide} o label passa de uma linha (tem ${miss.has} caracteres). Encurte o label.`;
      case "texto":
        return miss.fits > 0
          ? `${slide} o texto passa do fim do slide. Cabem até ${miss.fits} caracteres de texto nele, e ele tem ${miss.has}.`
          : `${slide} não sobra espaço para texto neste slide. Deixe lines vazio ou leve o texto para outro slide.`;
      case "cartoes":
        return miss.fits > 0
          ? `${slide} o texto dos cartões passa do espaço. Cabem até ${miss.fits} caracteres em cada cartão, e o maior tem ${miss.has}.`
          : `${slide} os cartões não cabem neste slide. Deixe só dois cartões, ou leve um para outro slide.`;
      case "figura":
        return miss.fits > 0
          ? `${slide} a legenda e a fonte da figura passam do espaço. Cabem até ${miss.fits} caracteres nas duas juntas, e elas têm ${miss.has}.`
          : `${slide} a figura não cabe com este título. Encurte o título ou tire a figura.`;
      default:
        return `${slide} não coube na arte. Encurte os textos deste slide.`;
    }
  });
}

/** What the art says of a reason it did not fit, to the AI that shortens. */
const ART_REASONS: Record<string, string> = {
  titulo_linhas: "o título passou de três linhas na arte. Encurte o título.",
  letra_pequena: "um texto ficaria menor que a letra mínima da arte. Encurte os textos deste slide.",
  fora_da_margem: "um texto passou da margem ou do fim do slide na arte. Encurte os textos deste slide.",
  canto_do_feed: "um texto ficou sob o canto que o feed cobre. Encurte os textos deste slide.",
  texto_barrado: "um trecho deste slide é barrado pela regra da OAB. Reescreva-o sem ele.",
};

/**
 * What the AI is told when the art asked the shortening (parity MK-044): what the measure here finds, slide by slide,
 * and, for each slide the art found and the measure did not (the art lays out in its own browser), the art's reason.
 */
export function artOverLines(artOver: unknown, misses: readonly SlideMiss[]): string[] {
  const lines = fitLines(misses);
  const measured = new Set(misses.map((miss) => miss.index));
  const said = new Set<string>();
  for (const item of Array.isArray(artOver) ? artOver : []) {
    const index = Number((item as { index?: unknown })?.index);
    const reason = String((item as { reason?: unknown })?.reason ?? "");
    if (!Number.isInteger(index) || index < 1 || measured.has(index) || !ART_REASONS[reason]) continue;
    const line = `- slide ${index}: ${ART_REASONS[reason]}`;
    if (!said.has(line)) {
      said.add(line);
      lines.push(line);
    }
  }
  return lines;
}
