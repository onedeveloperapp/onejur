/**
 * The colours of the firm's art (0387; the canvas of the Artes, 2026-12-07): the ground, the words and the one
 * highlight a slide is drawn with, made of the colour the firm gave in its brand (0258) and checked by contrast before
 * a theme is offered. Pure, and run in the browser (the preview) and in OneJur's server's page (the files) alike, so it
 * repeats the contrast of `@flyee/documents/brand` (WCAG 2), which carries sharp and stays on the server.
 *
 * - Claro: a warm paper ground, the firm's colour darkened until it reads on it (3:1, the measure of large letters:
 *   every highlight of a slide is 54 px or more).
 * - Escuro: a near-black ground, the firm's colour lightened until it reads on it.
 * - Cor da marca: the ground is the firm's colour, the words white or near-black, whichever reads better; offered only
 *   when they reach 4.5:1 on it.
 *
 * With no choice of the firm, OneJur picks: Claro when the firm's colour reads on the paper as it is, Escuro otherwise.
 */

export const ART_THEMES = ["claro", "escuro", "marca"] as const;
export type ArtThemeKey = (typeof ART_THEMES)[number];

export type ArtTheme = {
  key: ArtThemeKey;
  /** The ground. */
  bg: string;
  /** The words. */
  ink: string;
  /** A label, a source: still readable as large letters. */
  muted: string;
  /** The one highlight: a title's first line, a rule, a card's number, the pill. */
  accent: string;
  /** The words on the highlight (the pill). */
  onAccent: string;
  /** A card's ground. */
  surface: string;
  /** The dots of the other slides. */
  dim: string;
  /** Whether the ground is light. */
  light: boolean;
};

/** The highlight of a firm that gave no colour: a sober blue, until its own colour replaces it. */
export const ART_NO_COLOR = "#3b5b7d";

const PAPER = "#f4f1ea";
const PAPER_INK = "#141413";
const NIGHT = "#141416";
const NIGHT_INK = "#f3f1ea";
const WHITE = "#ffffff";

/** Large letters (a highlight) and small ones (the words) as WCAG 2 measures them. */
export const LARGE_CONTRAST = 3;
export const TEXT_CONTRAST = 4.5;

type Rgb = { r: number; g: number; b: number };

export function readHex(value: string | null | undefined): Rgb | null {
  const match = /^#?([0-9a-f]{6})$/i.exec((value ?? "").trim());
  if (!match) return null;
  const n = Number.parseInt(match[1]!, 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

const hex = ({ r, g, b }: Rgb) =>
  `#${[r, g, b]
    .map((v) =>
      Math.round(Math.min(255, Math.max(0, v)))
        .toString(16)
        .padStart(2, "0"),
    )
    .join("")}`;

/** `a` moved toward `b` by `t` (0 is `a`, 1 is `b`). */
export function mix(a: string, b: string, t: number): string {
  const A = readHex(a);
  const B = readHex(b);
  if (!A || !B) return a;
  return hex({ r: A.r + (B.r - A.r) * t, g: A.g + (B.g - A.g) * t, b: A.b + (B.b - A.b) * t });
}

export function luminance(value: string): number {
  const rgb = readHex(value);
  if (!rgb) return 0;
  const channel = (v: number) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(rgb.r) + 0.7152 * channel(rgb.g) + 0.0722 * channel(rgb.b);
}

export function contrast(a: string, b: string): number {
  const la = luminance(a);
  const lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

/** `color` moved toward `toward` in small steps until it reaches `least` against `ground` (or becomes `toward`). */
function until(color: string, toward: string, ground: string, least: number): string {
  for (let step = 0; step <= 20; step += 1) {
    const candidate = mix(color, toward, step / 20);
    if (contrast(candidate, ground) >= least) return candidate;
  }
  return toward;
}

/** Of two colours, the one that reads better on `ground`. */
function better(ground: string, a: string, b: string): string {
  return contrast(a, ground) >= contrast(b, ground) ? a : b;
}

function finish(key: ArtThemeKey, bg: string, ink: string, muted: string, accent: string): ArtTheme {
  const light = luminance(bg) > 0.18;
  return {
    key,
    bg,
    ink,
    muted,
    accent,
    onAccent: better(accent, WHITE, PAPER_INK),
    surface: mix(bg, ink, key === "marca" ? 0.12 : light ? 0.06 : 0.08),
    dim: mix(bg, ink, 0.28),
    light,
  };
}

function normalized(color: string | null | undefined): string | null {
  const rgb = readHex(color);
  return rgb ? hex(rgb) : null;
}

function claro(color: string): ArtTheme {
  return finish(
    "claro",
    PAPER,
    PAPER_INK,
    until("#8e8a80", PAPER_INK, PAPER, TEXT_CONTRAST),
    until(color, "#000000", PAPER, LARGE_CONTRAST),
  );
}

function escuro(color: string): ArtTheme {
  return finish(
    "escuro",
    NIGHT,
    NIGHT_INK,
    until("#8a8781", NIGHT_INK, NIGHT, TEXT_CONTRAST),
    until(color, WHITE, NIGHT, LARGE_CONTRAST),
  );
}

/** The firm's colour as the ground, or null when no words read well enough on it. */
function marca(color: string): ArtTheme | null {
  const ink = better(color, WHITE, PAPER_INK);
  if (contrast(ink, color) < TEXT_CONTRAST) return null;
  const accent = until(mix(color, ink, 0.55), ink, color, LARGE_CONTRAST);
  const muted = until(mix(ink, color, 0.3), ink, color, TEXT_CONTRAST);
  return finish("marca", color, ink, muted, accent);
}

/** The three themes of a firm's colour (none for a firm with no colour, whose ground cannot be its colour). */
export function artThemes(color: string | null | undefined): Record<ArtThemeKey, ArtTheme | null> {
  const own = normalized(color);
  const base = own ?? ART_NO_COLOR;
  return { claro: claro(base), escuro: escuro(base), marca: own ? marca(own) : null };
}

/** What OneJur picks with no choice of the firm: Claro when the colour reads on the paper as it is. */
export function autoArtTheme(color: string | null | undefined): ArtThemeKey {
  const own = normalized(color);
  if (!own) return "claro";
  return contrast(own, PAPER) >= LARGE_CONTRAST ? "claro" : "escuro";
}

/** The theme a slide is drawn with: the firm's choice when it can be drawn, OneJur's pick otherwise. */
export function artTheme(color: string | null | undefined, choice: ArtThemeKey | null | undefined): ArtTheme {
  const themes = artThemes(color);
  const chosen = choice ? themes[choice] : null;
  return chosen ?? themes[autoArtTheme(color)]!;
}

/** The themes a firm may choose: Cor da marca only where words read on its colour. */
export function offeredArtThemes(color: string | null | undefined): ArtThemeKey[] {
  const themes = artThemes(color);
  return ART_THEMES.filter((key) => themes[key] !== null);
}
