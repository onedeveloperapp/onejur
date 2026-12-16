import { type ArtTheme, LARGE_CONTRAST, luminance } from "./art-theme.ts";

/**
 * Where everything of a slide of the firm's content goes (0387; the canvas of the Artes, 2026-12-07), as a list of
 * drawing operations and the checks of the slide. Pure: the measure of a text comes from outside (a canvas in the
 * browser and in OneJur's server's page, a stand-in in the tests), so the preview a person sees and the file the firm
 * posts are laid out by this same code, with the same letter (Inter, bundled). The models are the flyee carousel's
 * (gancho, ponto, chamada), as stills: a margin of 72 px, the two corners the feed covers (the counter, the sound) left
 * free, the reply bar and the top bar of a story left free, one highlight, and no letter under 44 px.
 *
 * A text that does not fit is never made smaller (the owner's yes of 2026-12-07): the slide says what did not fit,
 * and OneJur shortens the text and draws again.
 */

/** The version of this layout: a slide drawn by another is drawn again. */
export const ART_LAYOUT_VERSION = 3;

export const ART_RATIOS = ["4:5", "1:1", "9:16"] as const;
export type ArtRatio = (typeof ART_RATIOS)[number];
export const ART_FORMATS = ["post", "carrossel", "story"] as const;
export type ArtFormat = (typeof ART_FORMATS)[number];

export const ART_SIZES: Record<ArtRatio, { width: number; height: number }> = {
  "4:5": { width: 1080, height: 1350 },
  "1:1": { width: 1080, height: 1080 },
  "9:16": { width: 1080, height: 1920 },
};

/** Why a slide does not go out as it is: each one OneJur mends by shortening the text, or a rule of the OAB's. */
export const ART_PROBLEMS = [
  "titulo_linhas",
  "letra_pequena",
  "fora_da_margem",
  "canto_do_feed",
  "texto_barrado",
] as const;
export type ArtProblem = (typeof ART_PROBLEMS)[number];

export type ArtCard = { title?: string | null; text?: string | null };
export type ArtFigure = { value?: string | null; caption?: string | null; source?: string | null };
export type ArtSlide = {
  role: "gancho" | "ponto" | "chamada";
  label?: string | null;
  title: string;
  lines?: readonly (string | null | undefined)[] | null;
  cards?: readonly (ArtCard | null | undefined)[] | null;
  figure?: ArtFigure | null;
};

export type ArtFont = { size: number; weight: 500 | 700 | 800; tracking: number; upper?: boolean };
/** The width of a text in pixels, in the given font. */
export type Measure = (text: string, font: ArtFont) => number;

/** The firm's logo as the page measured it: its size and how light its ink is (0 black, 1 white), or none. */
export type ArtLogo = { width: number; height: number; luminance: number | null };

export type ArtFrame = {
  format: ArtFormat;
  ratio: ArtRatio;
  /** The slide's place, from 0. */
  index: number;
  total: number;
  theme: ArtTheme;
  firmName: string;
  logo: ArtLogo | null;
};

export type ArtOp =
  | { kind: "ground"; color: string }
  | { kind: "glow"; x: number; y: number; r: number; color: string; alpha: number }
  | { kind: "rect"; x: number; y: number; w: number; h: number; r: number; color: string }
  | {
      kind: "text";
      x: number;
      y: number;
      text: string;
      font: ArtFont;
      color: string;
      /** `start` writes from x with the top at y; `center` centres the text on (x, y). */
      anchor: "start" | "center";
    }
  | { kind: "chevron"; x: number; y: number; size: number; color: string; width: number }
  | { kind: "logo"; x: number; y: number; w: number; h: number };

export type LaidSlide = { width: number; height: number; ops: ArtOp[]; problems: ArtProblem[] };

export const ART_MARGIN = 72;
/** The corners the feed covers: the counter "1/N" at the top right, the sound at the bottom right. */
export const ART_CORNERS = { counter: { w: 170, h: 80 }, sound: { w: 100, h: 100 } };
/** What a story keeps for itself: the bar of the account above, the reply below. */
export const STORY_ZONES = { top: 250, bottom: 340, sides: 60 };
/** The smallest letter of a slide. */
export const ART_SMALLEST = 44;
export const TITLE_LINES = 3;
const CARD_LINES = 2;

type Sizes = {
  gancho: number;
  ponto: number;
  chamada: number;
  body: number;
  cardTitle: number;
  card: number;
  figure: number;
  caption: number;
  label: number;
  source: number;
  pill: number;
  name: number;
};

const TALL: Sizes = {
  gancho: 176,
  ponto: 140,
  chamada: 150,
  body: 58,
  cardTitle: 60,
  card: 48,
  figure: 300,
  caption: 48,
  label: 44,
  source: 44,
  pill: 58,
  name: 44,
};

const SQUARE: Sizes = {
  gancho: 150,
  ponto: 120,
  chamada: 128,
  body: 52,
  cardTitle: 56,
  card: 46,
  figure: 240,
  caption: 46,
  label: 44,
  source: 44,
  pill: 54,
  name: 44,
};

const TITLE_HEIGHT = 1.02;
const BODY_HEIGHT = 1.25;
const RULE = { w: 180, h: 8 };
const DOT = { size: 10, gap: 12, wide: 3.6 };
const CHEVRON = 26;
const LOGO_HEIGHT = 72;
const LOGO_WIDEST = 480;
const PLATE = 20;

type Box = { x: number; y: number; w: number; h: number };

/** The safe area of a slide: the margin, the feed's two corners, and a story's top and reply bars. */
export function artSafeArea(format: ArtFormat, ratio: ArtRatio) {
  const { width, height } = ART_SIZES[ratio];
  const counter = { x: width - ART_CORNERS.counter.w, y: 0, w: ART_CORNERS.counter.w, h: ART_CORNERS.counter.h };
  const sound = {
    x: width - ART_CORNERS.sound.w,
    y: height - ART_CORNERS.sound.h,
    w: ART_CORNERS.sound.w,
    h: ART_CORNERS.sound.h,
  };
  let top = ART_MARGIN;
  let bottom = height - ART_MARGIN;
  let left = ART_MARGIN;
  let right = width - ART_MARGIN;
  if (format === "story") {
    top = Math.max(top, STORY_ZONES.top);
    bottom = Math.min(bottom, height - STORY_ZONES.bottom);
    left = Math.max(left, STORY_ZONES.sides);
    right = Math.min(right, width - STORY_ZONES.sides);
  } else {
    top = Math.max(top, counter.y + counter.h);
    bottom = Math.min(bottom, sound.y);
  }
  return { x: left, y: top, w: right - left, h: bottom - top, right, bottom, width, height, counter, sound };
}

/**
 * What cites a number, and the number it cites: a line never ends on "art." and leaves "27." alone on the next (the
 * first art drawn on OneJur's server, 2026-12-08, did, twice).
 */
const CITES =
  /^(?:arts?\.|§§?|n\.?[º°]s?\.?|n\.|incs?\.|al\.|par\.|pp?\.|fls?\.|cap\.|lei|leis|súmula|tema|resolução|decreto|portaria|provimento)$/iu;
const CITED = /^(?:[\d§]|[IVXLC]+[,.;:)]?$)/u;

/** A paragraph's words, each one that cites a number joined to the number it cites ("Lei nº 14.034" is one). */
function units(paragraph: string): string[] {
  const words = paragraph.split(/\s+/).filter(Boolean);
  const cites = (i: number): boolean =>
    i < words.length - 1 && CITES.test(words[i]!) && (CITED.test(words[i + 1]!) || cites(i + 1));
  const out: string[] = [];
  for (let i = 0; i < words.length; i += 1) {
    let unit = words[i]!;
    while (cites(i)) {
      i += 1;
      unit = `${unit} ${words[i]!}`;
    }
    out.push(unit);
  }
  return out;
}

/**
 * A text broken into lines no wider than `maxWidth`, word by word (a word wider than it keeps a line of its own), a
 * cited number kept beside what cites it.
 */
export function wrapText(text: string, maxWidth: number, font: ArtFont, measure: Measure): string[] {
  const lines: string[] = [];
  for (const paragraph of text.split("\n")) {
    let line = "";
    for (const word of units(paragraph)) {
      const candidate = line ? `${line} ${word}` : word;
      if (!line || measure(shown(candidate, font), font) <= maxWidth) line = candidate;
      else {
        lines.push(line);
        line = word;
      }
    }
    if (line) lines.push(line);
  }
  return lines;
}

const shown = (text: string, font: ArtFont) => (font.upper ? text.toLocaleUpperCase("pt-BR") : text);
const clean = (value: string | null | undefined) => (value ?? "").replace(/[ \t]+/g, " ").trim();

const overlaps = (a: Box, b: Box) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

/** Whether this slide carries the firm's mark: every slide of a post or a story, the last of a carousel. */
export function carriesMark(frame: Pick<ArtFrame, "format" | "index" | "total">): boolean {
  return frame.format !== "carrossel" || frame.index === frame.total - 1;
}

/** A slide laid out: what to draw, in order, and what did not fit. */
export function layoutSlide(slide: ArtSlide, frame: ArtFrame, measure: Measure): LaidSlide {
  const safe = artSafeArea(frame.format, frame.ratio);
  const sizes = frame.ratio === "1:1" ? SQUARE : TALL;
  const theme = frame.theme;
  const ops: ArtOp[] = [];
  const problems = new Set<ArtProblem>();
  const content: Box[] = [];
  const carousel = frame.format === "carrossel" && frame.total > 1;
  const mark = carriesMark(frame);
  const last = frame.index === frame.total - 1;

  ops.push({ kind: "ground", color: theme.bg });
  ops.push({
    kind: "glow",
    x: safe.width * 0.82,
    y: safe.height * 0.18,
    r: safe.width * 0.8,
    color: theme.key === "marca" ? theme.ink : theme.accent,
    alpha: theme.key === "marca" ? 0.1 : 0.08,
  });

  // The bottom line: the dots of a carousel, and the mark (the logo, or the firm's name) where it goes.
  const dotsY = safe.bottom - 5;
  let floor = carousel ? dotsY - DOT.size / 2 - 60 : safe.bottom;
  const bottomOps: ArtOp[] = [];
  if (mark) {
    const top = markOps(frame, safe, sizes, measure, bottomOps, carousel);
    floor = Math.min(floor, top - 48);
  }
  if (carousel) dotOps(frame, safe, dotsY, mark, bottomOps);

  /** A block of text at `y`, its lines kept; checks its width and its letter. */
  const block = (
    text: string,
    y: number,
    font: ArtFont,
    lineHeight: number,
    color: string | ((line: number, paragraph: number) => string),
    maxWidth = safe.w,
    x = safe.x,
  ): { bottom: number; lines: number } => {
    if (font.size < ART_SMALLEST) problems.add("letra_pequena");
    const lh = Math.round(font.size * lineHeight);
    let cursor = y;
    let count = 0;
    const paragraphs = text.split("\n");
    paragraphs.forEach((paragraph, p) => {
      for (const line of wrapText(paragraph, maxWidth, font, measure)) {
        const words = shown(line, font);
        const width = measure(words, font);
        if (width > maxWidth + 0.5) problems.add("fora_da_margem");
        ops.push({
          kind: "text",
          x,
          y: cursor,
          text: words,
          font,
          color: typeof color === "function" ? color(count, p) : color,
          anchor: "start",
        });
        content.push({ x, y: cursor, w: width, h: lh });
        cursor += lh;
        count += 1;
      }
    });
    return { bottom: cursor, lines: count };
  };

  const rule = (y: number) => {
    ops.push({ kind: "rect", x: safe.x, y, w: RULE.w, h: RULE.h, r: RULE.h / 2, color: theme.accent });
    content.push({ x: safe.x, y, w: RULE.w, h: RULE.h });
    return y + RULE.h;
  };

  const title = clean(slide.title).replace(/\s*\n\s*/g, "\n");
  const lines = (slide.lines ?? []).map(clean).filter(Boolean);
  const label = clean(slide.label);
  const titleSize = slide.role === "gancho" ? sizes.gancho : slide.role === "chamada" ? sizes.chamada : sizes.ponto;
  const titleFont: ArtFont = { size: titleSize, weight: 800, tracking: -0.025 };
  const bodyFont: ArtFont = { size: sizes.body, weight: 500, tracking: 0 };
  // The first given line of a gancho's or a chamada's title is the highlight, when the title has more than one.
  const highlighted = slide.role !== "ponto" && title.includes("\n");
  const titleColor = (_line: number, paragraph: number) => (highlighted && paragraph === 0 ? theme.accent : theme.ink);

  if (label && slide.role !== "chamada") {
    // The label has the one line above the title: a second would run over it.
    const above = block(
      label,
      safe.y + 16,
      { size: sizes.label, weight: 700, tracking: 0.14, upper: true },
      1.2,
      theme.muted,
    );
    if (above.lines > 1) problems.add("fora_da_margem");
  }
  const heading = block(title, safe.y + 96, titleFont, TITLE_HEIGHT, titleColor);
  if (heading.lines > TITLE_LINES) problems.add("titulo_linhas");
  let y = heading.bottom;

  if (slide.role === "gancho") {
    y = rule(y + 48) + 44;
    for (const line of lines) y = block(line, y, bodyFont, BODY_HEIGHT, theme.ink, Math.min(safe.w, 900)).bottom;
  } else if (slide.role === "ponto") {
    y += 56;
    const cards = (slide.cards ?? []).filter((card): card is ArtCard =>
      Boolean(clean(card?.text) || clean(card?.title)),
    );
    const figure = slide.figure ?? null;
    const value = clean(figure?.value);
    const caption = clean(figure?.caption);
    const source = clean(figure?.source);
    if (cards.length === 0 && !value) y = rule(y - 8) + 44;
    const drawn = cards.slice(0, 3);
    // The cards' texts start on one column, beside the widest of their numbers or words.
    const widest = Math.max(0, ...drawn.map((card, i) => measure(cardNumber(card, i), cardFonts(sizes).number)));
    const column = safe.x + Math.max(160, 40 + widest + 40);
    drawn.forEach((card, i) => {
      y = cardOps(card, i, y, column, safe, sizes, theme, measure, ops, content, problems) + 24;
    });
    if (cards.length > 3) problems.add("fora_da_margem");
    if (cards.length > 0) y += 24;
    if (value) {
      y = block(value, y, { size: sizes.figure, weight: 800, tracking: -0.03 }, 1.0, theme.accent).bottom + 12;
      if (caption)
        y = block(caption, y, { size: sizes.caption, weight: 500, tracking: 0 }, BODY_HEIGHT, theme.ink).bottom;
      y += 40;
    } else if (caption) {
      y = block(caption, y, { size: sizes.caption, weight: 500, tracking: 0 }, BODY_HEIGHT, theme.ink).bottom + 40;
    }
    for (const line of lines) y = block(line, y, bodyFont, BODY_HEIGHT, theme.ink).bottom;
    if (source) {
      y = block(source, y + 40, { size: sizes.source, weight: 500, tracking: 0 }, BODY_HEIGHT, theme.muted).bottom;
    }
  } else {
    y += 48;
    for (const line of lines) y = block(line, y, bodyFont, BODY_HEIGHT, theme.ink).bottom;
    if (label) y = pillOps(label, y + 56, safe, sizes, theme, measure, ops, content);
  }

  // Nothing of the slide's own reaches the bottom line, leaves the margin or sits under a corner of the feed.
  for (const box of content) {
    if (box.y + box.h > floor + 0.5 || box.x + box.w > safe.right + 0.5 || box.y < safe.y - 0.5) {
      problems.add("fora_da_margem");
    }
    if (frame.format !== "story" && (overlaps(box, safe.counter) || overlaps(box, safe.sound)))
      problems.add("canto_do_feed");
  }

  ops.push(...bottomOps);
  if (carousel && !last) {
    const x = Math.min(safe.right - CHEVRON, safe.sound.x - CHEVRON * 3.5);
    ops.push({ kind: "chevron", x, y: dotsY, size: CHEVRON, color: theme.muted, width: 5 });
  }
  return { width: safe.width, height: safe.height, ops, problems: ART_PROBLEMS.filter((p) => problems.has(p)) };
}

type Safe = ReturnType<typeof artSafeArea>;

/** A card's number (or word): its own title, or its place. */
const cardNumber = (card: ArtCard, index: number) => clean(card.title) || String(index + 1).padStart(2, "0");

/** The letters of a card: its number (or word), and its text. */
const cardFonts = (sizes: Sizes): { number: ArtFont; text: ArtFont } => ({
  number: { size: sizes.cardTitle, weight: 800, tracking: -0.02 },
  text: { size: sizes.card, weight: 500, tracking: 0 },
});

/** A card at `y`, its text starting at `textX` (the column every card of the slide shares). Its bottom. */
function cardOps(
  card: ArtCard,
  index: number,
  y: number,
  textX: number,
  safe: Safe,
  sizes: Sizes,
  theme: ArtTheme,
  measure: Measure,
  ops: ArtOp[],
  content: Box[],
  problems: Set<ArtProblem>,
): number {
  const number = cardNumber(card, index);
  const { number: numberFont, text: textFont } = cardFonts(sizes);
  const numberWidth = measure(number, numberFont);
  const maxWidth = safe.right - 40 - textX;
  const text = clean(card.text);
  const lines = text ? wrapText(text, maxWidth, textFont, measure) : [];
  if (lines.length > CARD_LINES) problems.add("fora_da_margem");
  const lh = Math.round(textFont.size * 1.15);
  const h = Math.max(144, lines.length * lh + 64);
  ops.push({ kind: "rect", x: safe.x, y, w: safe.w, h, r: 24, color: theme.surface });
  content.push({ x: safe.x, y, w: safe.w, h });
  ops.push({
    kind: "text",
    x: safe.x + 40,
    y: y + (h - Math.round(numberFont.size * TITLE_HEIGHT)) / 2,
    text: number,
    font: numberFont,
    color: theme.accent,
    anchor: "start",
  });
  if (numberWidth > textX - safe.x - 40) problems.add("fora_da_margem");
  let cursor = y + (h - lines.length * lh) / 2;
  for (const line of lines) {
    if (measure(line, textFont) > maxWidth + 0.5) problems.add("fora_da_margem");
    ops.push({ kind: "text", x: textX, y: cursor, text: line, font: textFont, color: theme.ink, anchor: "start" });
    cursor += lh;
  }
  return y + h;
}

function pillOps(
  label: string,
  y: number,
  safe: Safe,
  sizes: Sizes,
  theme: ArtTheme,
  measure: Measure,
  ops: ArtOp[],
  content: Box[],
): number {
  const font: ArtFont = { size: sizes.pill, weight: 800, tracking: 0.06, upper: true };
  const text = shown(label, font);
  const h = Math.round(sizes.pill * 2.2);
  const w = measure(text, font) + 120;
  ops.push({ kind: "rect", x: safe.x, y, w, h, r: h / 2, color: theme.accent });
  ops.push({ kind: "text", x: safe.x + w / 2, y: y + h / 2, text, font, color: theme.onAccent, anchor: "center" });
  content.push({ x: safe.x, y, w, h });
  return y + h;
}

/** The firm's mark at the bottom left: its logo (on a plate where it would not read), or its name. Its top. */
function markOps(frame: ArtFrame, safe: Safe, sizes: Sizes, measure: Measure, ops: ArtOp[], carousel: boolean): number {
  const theme = frame.theme;
  const bottom = frame.format === "story" ? safe.bottom : safe.height - ART_MARGIN;
  // On a carousel's last slide the dots go to the right of the line, so the mark keeps to the left of them.
  const room = carousel ? dotsStart(frame.total, safe) - 48 - safe.x : safe.w;
  const logo = frame.logo;
  if (logo && logo.width > 0 && logo.height > 0) {
    let h = LOGO_HEIGHT;
    let w = (logo.width / logo.height) * h;
    const widest = Math.min(LOGO_WIDEST, room);
    if (w > widest) {
      h = (h * widest) / w;
      w = widest;
    }
    const plate = logo.luminance !== null && !readsOn(logo.luminance, theme.bg);
    if (plate) {
      const plateColor = logo.luminance! < 0.5 ? "#ffffff" : "#141413";
      const top = bottom - h - PLATE * 2;
      ops.push({ kind: "rect", x: safe.x, y: top, w: w + PLATE * 2, h: h + PLATE * 2, r: 16, color: plateColor });
      ops.push({ kind: "logo", x: safe.x + PLATE, y: top + PLATE, w, h });
      return top;
    }
    ops.push({ kind: "logo", x: safe.x, y: bottom - h, w, h });
    return bottom - h;
  }
  const font: ArtFont = { size: sizes.name, weight: 700, tracking: 0 };
  const lh = Math.round(font.size * 1.2);
  const lines = wrapText(clean(frame.firmName), room, font, measure).slice(0, 2);
  const kept = lines.map((line, i) => (i === 1 && measure(line, font) > room ? cut(line, room, font, measure) : line));
  const top = bottom - kept.length * lh;
  kept.forEach((line, i) => {
    ops.push({ kind: "text", x: safe.x, y: top + i * lh, text: line, font, color: theme.ink, anchor: "start" });
  });
  return top;
}

/** A line cut, with an ellipsis, to the width it has. */
function cut(line: string, room: number, font: ArtFont, measure: Measure): string {
  let kept = line;
  while (kept.length > 1 && measure(`${kept}…`, font) > room) kept = kept.slice(0, -1).trimEnd();
  return `${kept}…`;
}

/** Whether ink of this relative luminance reads on the ground as large letters do (3:1). */
function readsOn(lightness: number, ground: string): boolean {
  const g = luminance(ground);
  return (Math.max(lightness, g) + 0.05) / (Math.min(lightness, g) + 0.05) >= LARGE_CONTRAST;
}

/** Where the dots start when they keep to the right of the bottom line, short of the corner of the sound. */
function dotsStart(total: number, safe: Safe): number {
  const width = (total - 1) * (DOT.size + DOT.gap) + DOT.size * DOT.wide;
  return safe.sound.x - CHEVRON * 2.5 - width;
}

function dotOps(frame: ArtFrame, safe: Safe, y: number, mark: boolean, ops: ArtOp[]): void {
  const total = frame.total;
  // Beside the mark they keep to the right of the line, short of the corner of the sound.
  let x = mark ? dotsStart(total, safe) : safe.x;
  for (let i = 0; i < total; i += 1) {
    const current = i === frame.index;
    const w = current ? DOT.size * DOT.wide : DOT.size;
    ops.push({
      kind: "rect",
      x,
      y: y - DOT.size / 2,
      w,
      h: DOT.size,
      r: DOT.size / 2,
      color: current ? frame.theme.accent : frame.theme.dim,
    });
    x += w + DOT.gap;
  }
}
