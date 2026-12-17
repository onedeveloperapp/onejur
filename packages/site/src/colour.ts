/**
 * The firm's colour on its site, kept readable: WCAG 2.2's contrast (1.4.3), 4.5:1 for text. The firm's colour is its
 * own and is never changed where it is only a fill; where words sit on it (a button) or it colours words (a link), OneJur
 * darkens it, in the same hue, until it reads.
 */

export const HEX = /^#[0-9a-f]{6}$/i;

type Rgb = [number, number, number];

export function parseHex(hex: string): Rgb {
  if (!HEX.test(hex)) throw new Error("colour_invalid");
  const value = Number.parseInt(hex.slice(1), 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}

const toHex = (rgb: Rgb): string =>
  `#${rgb
    .map((channel) =>
      Math.round(Math.min(255, Math.max(0, channel)))
        .toString(16)
        .padStart(2, "0"),
    )
    .join("")}`;

const linear = (channel: number): number => {
  const c = channel / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};

/** The relative luminance of a colour (WCAG 2.2). */
export function luminance(hex: string): number {
  const [r, g, b] = parseHex(hex).map(linear) as Rgb;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** The contrast ratio between two colours, from 1 to 21. */
export function contrast(a: string, b: string): number {
  const [high, low] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (high + 0.05) / (low + 0.05);
}

/** A colour mixed with another: `amount` 0 keeps the first, 1 gives the second. */
export function mix(a: string, b: string, amount: number): string {
  const from = parseHex(a);
  const to = parseHex(b);
  return toHex(from.map((channel, i) => channel + (to[i]! - channel) * amount) as Rgb);
}

/** The colour, darkened toward black in small steps until it reaches `ratio` against `ground`. */
export function darkenTo(hex: string, ground: string, ratio = 4.5): string {
  let colour = hex.toLowerCase();
  for (let step = 0; step <= 20 && contrast(colour, ground) < ratio; step += 1)
    colour = mix(hex, "#000000", step * 0.05);
  return colour;
}

export const WHITE = "#ffffff";
export const INK = "#1a1a1a";

/** The colours of a site, from the firm's one colour. */
export interface SitePalette {
  /** The firm's colour, untouched: fills and marks. */
  brand: string;
  /** The firm's colour where it holds white words (buttons, the letter of the mark) or colours words on white (links). */
  strong: string;
  /** A light tint of the firm's colour for the ground of a band. */
  tint: string;
  /** Text on the tint and on white. */
  ink: string;
  /** Secondary text, still 4.5:1 on white and on the tint. */
  muted: string;
}

export function paletteOf(colour: string): SitePalette {
  const brand = HEX.test(colour) ? colour.toLowerCase() : "#1f5f4a";
  const tint = mix(brand, WHITE, 0.92);
  return {
    brand,
    strong: darkenTo(brand, tint),
    tint,
    ink: INK,
    muted: darkenTo("#5f5f5f", tint),
  };
}
