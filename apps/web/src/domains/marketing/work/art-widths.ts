import type { ArtFont, Measure } from "../views/art-layout.ts";
import table from "./art-widths.json" with { type: "json" };

/**
 * The art's letter measured on OneJur's server (2026-12-08): the width of each character and each pair's kerning of Inter
 * at the weights the art uses, measured in Chromium by `scripts/art-widths.mjs` and checked there against the canvas
 * (within half a pixel). It measures as `canvasMeasure` does: the text as given (the layout already gives it as
 * shown), the tracking of the font in em. Server only: the table never goes to a browser, which measures itself.
 * A character the table lacks counts as the widest it has, so a text never fits here that would not fit the art.
 */

type Widths = { advance: Map<string, number>; kern: Map<string, number>; widest: number };

/** The file and the fingerprint of the letter the table was measured from (`widths.test.ts` holds them together). */
export const ART_WIDTHS_FONT = { file: table.font, sha256: table.sha256 };

const chars = [...table.chars];
const weights = new Map<number, Widths>(
  Object.entries(table.weights).map(([weight, w]) => {
    const kern = new Map<string, number>();
    for (let i = 0; i < w.kern.length; i += 1) kern.set(w.pairs.slice(i * 2, i * 2 + 2), w.kern[i] ?? 0);
    const advance = new Map<string, number>(chars.map((c, i) => [c, w.advance[i] ?? 0]));
    return [Number(weight), { advance, kern, widest: Math.max(...w.advance) }] as const;
  }),
);
const measured = [...weights.keys()].sort((a, b) => a - b);

/** The table of a weight: its own, or the next heavier one the table has (a heavier letter is wider). */
function widthsOf(weight: number): Widths {
  const at = measured.find((w) => w >= weight) ?? measured[measured.length - 1]!;
  return weights.get(at)!;
}

/** The art's measure on the server: the width in pixels of a text in a font of the art. */
export function artWidths(): Measure {
  return (text: string, font: ArtFont) => {
    const w = widthsOf(font.weight);
    let units = 0;
    let previous = "";
    let count = 0;
    for (const c of text) {
      units += w.advance.get(c) ?? w.widest;
      if (previous) units += w.kern.get(previous + c) ?? 0;
      previous = c;
      count += 1;
    }
    const spacing = Math.round(font.tracking * font.size * 100) / 100;
    return (units * font.size) / table.unit + spacing * count;
  };
}
