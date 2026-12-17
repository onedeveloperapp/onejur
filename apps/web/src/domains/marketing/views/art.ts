// The Artes as the screen, the worker and the page that draws share them (parity MK-050 to MK-054; ONE's 0387): a
// piece's art as the board reads it, what OneJur's server hands the page that draws and what the page gives back, the
// name of the files a person downloads, and the words of a slide for who cannot see it. Pure.
import type { ContentSlide } from "@onejur/rules/conteudo";
import {
  ART_PROBLEMS,
  ART_SIZES,
  type ArtFormat,
  type ArtFrame,
  type ArtLogo,
  type ArtProblem,
  type ArtRatio,
  type ArtSlide,
} from "./art-layout.ts";
import { ART_THEMES, artTheme, type ArtTheme, type ArtThemeKey, offeredArtThemes } from "./art-theme.ts";

export const ART_STATES = ["pedida", "pronta", "nao_coube", "falhou"] as const;
export type ArtState = (typeof ART_STATES)[number];

/** What did not fit of a slide (from 1), or a text the OAB's rule bars, with the finding's code. */
export type ArtOver = { index: number; reason: ArtProblem; code?: string };

/** A piece's art as the board reads it (api.content_board): the latest version not replaced. */
export interface ArtRead {
  version: number;
  state: ArtState;
  format: ArtFormat;
  ratio: ArtRatio;
  slides: ContentSlide[];
  color: string | null;
  theme_choice: ArtThemeKey | null;
  /** The theme it was drawn with; null while it waits. */
  theme: ArtThemeKey | null;
  firm_name: string;
  logo_file_id: string | null;
  files: { slide: number; file_id: string; width: number; height: number; bytes: number }[];
  pdf_file_id: string | null;
  zip_file_id: string | null;
  over: ArtOver[];
  problem: string | null;
  asked_at: string;
  drawn_at: string | null;
}

/** The firm's brand as the Artes draw it, and whether this person chooses the theme (api.content_board's brand). */
export interface ArtBrandRead {
  color: string | null;
  theme: ArtThemeKey | null;
  logo_file_id: string | null;
  firm_name: string | null;
  may_theme: boolean;
}

/** A slide as the Artes lay it out. */
export const artSlideOf = (slide: ContentSlide): ArtSlide => ({
  role: slide.role,
  label: slide.label || null,
  title: slide.title,
  lines: slide.lines,
  cards: slide.cards,
  figure: slide.figure,
});

/** The theme an art is drawn with: the one it was drawn with, or the firm's choice when it can be drawn, else OneJur's. */
export const themeOfArt = (art: Pick<ArtRead, "color" | "theme_choice" | "theme">): ArtTheme =>
  art.theme ? artTheme(art.color, art.theme) : artTheme(art.color, art.theme_choice);

/** The frame of one slide of an art, as OneJur's server lays it. */
export function artFrameOf(
  art: Pick<ArtRead, "format" | "ratio" | "slides" | "color" | "theme_choice" | "theme" | "firm_name">,
  index: number,
  logo: ArtLogo | null,
): ArtFrame {
  return {
    format: art.format,
    ratio: art.ratio,
    index,
    total: art.slides.length,
    theme: themeOfArt(art),
    firmName: art.firm_name,
    logo,
  };
}

/** The art's measure on a screen: the width over the height of its slides. */
export const artAspect = (ratio: ArtRatio): string => `${ART_SIZES[ratio].width} / ${ART_SIZES[ratio].height}`;

/** The themes a firm of this colour may choose (Cor da marca only where words read on it), and its choice now. */
export function themeChoices(brand: Pick<ArtBrandRead, "color" | "theme">): {
  offered: ArtThemeKey[];
  chosen: ArtThemeKey | null;
} {
  const offered = offeredArtThemes(brand.color);
  const chosen = brand.theme && offered.includes(brand.theme) ? brand.theme : null;
  return { offered, chosen };
}

export const isArtTheme = (value: unknown): value is ArtThemeKey =>
  typeof value === "string" && (ART_THEMES as readonly string[]).includes(value);

/** What OneJur's server hands the page that draws (`work/art-page.ts`). */
export interface ArtJob {
  format: ArtFormat;
  ratio: ArtRatio;
  slides: ArtSlide[];
  theme: ArtTheme;
  firmName: string;
  /** The firm's logo as a data URL, or none. */
  logo: string | null;
  /** The slides to paint and give back (from 0); the others are only laid out, for their checks. */
  draw: number[];
}

/** What the page gives back of each slide. */
export interface ArtPainted {
  /** From 0. */
  index: number;
  problems: ArtProblem[];
  /** The slide as the JPEG a feed takes, in base64, when it was asked and fits. */
  jpeg: string | null;
  width: number;
  height: number;
}

/** The answer of a page, kept only in the shape it should have: anything else is the renderer's failure. */
export function paintedOf(raw: unknown, total: number): ArtPainted[] | null {
  if (!Array.isArray(raw) || raw.length !== total) return null;
  const out: ArtPainted[] = [];
  for (const [at, item] of raw.entries()) {
    if (typeof item !== "object" || item === null) return null;
    const slide = item as Partial<ArtPainted>;
    if (slide.index !== at || !Array.isArray(slide.problems)) return null;
    if (!slide.problems.every((p) => (ART_PROBLEMS as readonly string[]).includes(p))) return null;
    if (slide.jpeg !== null && typeof slide.jpeg !== "string") return null;
    if (!Number.isInteger(slide.width) || !Number.isInteger(slide.height)) return null;
    out.push({
      index: at,
      problems: slide.problems,
      jpeg: slide.jpeg ?? null,
      width: slide.width!,
      height: slide.height!,
    });
  }
  return out;
}

/** The longest name a piece's files take, before the slide's number and the extension. */
const LONGEST = 40;

/**
 * A name for the files of a piece (parity MK-054), from its title: plain letters, digits and dashes, cut after its last
 * whole word within 40 characters ("...-deve", never "...-deve-ofe"); a first word longer than that is cut.
 */
export function artFileName(title: string): string {
  const slug = title
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  if (slug.length <= LONGEST) return slug || "peca";
  const head = slug.slice(0, LONGEST + 1);
  const end = head.lastIndexOf("-");
  return end > 0 ? head.slice(0, end) : slug.slice(0, LONGEST);
}

/** The names of an art's files: each slide's JPEG (numbered in a carousel), the carousel's PDF and ZIP. */
export function artFileNames(
  title: string,
  total: number,
): { slide: (index: number) => string; pdf: string; zip: string } {
  const name = artFileName(title);
  return {
    slide: (index) => (total > 1 ? `${name}-${String(index + 1).padStart(2, "0")}.jpg` : `${name}.jpg`),
    pdf: `${name}.pdf`,
    zip: `${name}.zip`,
  };
}

/** What a slide says, for who cannot see it. */
export function slideWords(slide: ArtSlide | ContentSlide | undefined): string {
  if (!slide) return "";
  const parts: (string | null | undefined)[] = [slide.label, slide.title, ...(slide.lines ?? [])];
  for (const card of slide.cards ?? []) parts.push(card?.title, card?.text);
  if (slide.figure) parts.push(slide.figure.value, slide.figure.caption, slide.figure.source);
  return parts
    .filter((part): part is string => Boolean(part && part.trim()))
    .map((part) => part.replace(/\s*\n\s*/g, " ").trim())
    .join(". ");
}

/** A piece's art read back from the board's answer, or null when it is not one. */
export function artOf(raw: unknown): ArtRead | null {
  if (typeof raw !== "object" || raw === null) return null;
  const art = raw as Partial<ArtRead>;
  if (!(ART_STATES as readonly string[]).includes(art.state ?? "") || !Array.isArray(art.slides)) return null;
  if (!art.format || !art.ratio || !(art.ratio in ART_SIZES)) return null;
  return {
    ...(art as ArtRead),
    theme_choice: isArtTheme(art.theme_choice) ? art.theme_choice : null,
    theme: isArtTheme(art.theme) ? art.theme : null,
    files: Array.isArray(art.files) ? art.files : [],
    over: Array.isArray(art.over) ? art.over : [],
  };
}
