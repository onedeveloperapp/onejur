import {
  type ArtFont,
  type ArtFrame,
  type ArtLogo,
  type ArtSlide,
  carriesMark,
  type LaidSlide,
  layoutSlide,
  type Measure,
} from "./art-layout.ts";

/**
 * A laid-out slide painted on a canvas (parity MK-050 and MK-053; ONE's 0387), in the person's browser (the preview of
 * the Conteúdo's panel and the card's first slide) and in the page OneJur's server opens to make the files
 * (`work/art-page.ts`), with the same letter: Inter (its Latin cut, weights 500 to 800, under the OFL) in
 * `public/assets/fonts/inter-latin.woff2`, loaded under a name of its own so no font of the machine stands in for it.
 */

export const ART_FAMILY = "OneJur Arte Inter";
const FAMILY = `"${ART_FAMILY}", sans-serif`;

type Context = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
export type Picture = CanvasImageSource & { width: number; height: number };

const fontOf = (font: ArtFont) => `${font.weight} ${font.size}px ${FAMILY}`;
const tracking = (font: ArtFont) => `${Math.round(font.tracking * font.size * 100) / 100}px`;

function setFont(g: Context, font: ArtFont): void {
  g.font = fontOf(font);
  if ("letterSpacing" in g) (g as { letterSpacing: string }).letterSpacing = tracking(font);
}

/** The measure of a text on this canvas, in the art's letter. */
export function canvasMeasure(g: Context): Measure {
  const cache = new Map<string, number>();
  return (text, font) => {
    const key = `${fontOf(font)}|${font.tracking}|${text}`;
    const known = cache.get(key);
    if (known !== undefined) return known;
    setFont(g, font);
    const width = g.measureText(text).width;
    if (cache.size > 2000) cache.clear();
    cache.set(key, width);
    return width;
  };
}

/** Loads the art's letter from its bytes, once per page. */
export async function loadArtFont(bytes: ArrayBuffer): Promise<void> {
  if (typeof document === "undefined") return;
  for (const face of document.fonts) {
    if (face.family.replace(/"/g, "") === ART_FAMILY && face.status === "loaded") return;
  }
  const face = new FontFace(ART_FAMILY, bytes, { weight: "500 800", style: "normal" });
  await face.load();
  document.fonts.add(face);
}

const channel = (v: number) => {
  const c = v / 255;
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};

/** The relative luminance of a logo's ink (what is not see-through), or null when it has none or cannot be read. */
export function logoLuminance(picture: Picture): number | null {
  if (typeof OffscreenCanvas === "undefined") return null;
  const side = 64;
  const canvas = new OffscreenCanvas(side, side);
  const g = canvas.getContext("2d");
  if (!g) return null;
  g.drawImage(picture, 0, 0, side, side);
  let data: Uint8ClampedArray;
  try {
    data = g.getImageData(0, 0, side, side).data;
  } catch {
    // A picture of another origin without its permission cannot be read: no plate is decided from it.
    return null;
  }
  let sum = 0;
  let weight = 0;
  for (let i = 0; i < data.length; i += 4) {
    const alpha = data[i + 3]! / 255;
    if (alpha < 0.5) continue;
    sum += (0.2126 * channel(data[i]!) + 0.7152 * channel(data[i + 1]!) + 0.0722 * channel(data[i + 2]!)) * alpha;
    weight += alpha;
  }
  return weight > 0 ? sum / weight : null;
}

/** What a logo is to the layout: its size and its ink. */
export function artLogo(picture: Picture | null): ArtLogo | null {
  if (!picture || !picture.width || !picture.height) return null;
  return { width: picture.width, height: picture.height, luminance: logoLuminance(picture) };
}

function roundRect(g: Context, x: number, y: number, w: number, h: number, r: number): void {
  g.beginPath();
  if (!(w > 0) || !(h > 0)) return;
  const rr = Math.max(0, Math.min(r, w / 2, h / 2));
  g.moveTo(x + rr, y);
  g.arcTo(x + w, y, x + w, y + h, rr);
  g.arcTo(x + w, y + h, x, y + h, rr);
  g.arcTo(x, y + h, x, y, rr);
  g.arcTo(x, y, x + w, y, rr);
  g.closePath();
}

function rgba(color: string, alpha: number): string {
  const n = Number.parseInt(color.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${alpha})`;
}

/** The operations of a laid-out slide, in order, on a canvas of its size. */
export function paintSlide(g: Context, laid: LaidSlide, logo: Picture | null): void {
  g.save();
  for (const op of laid.ops) {
    switch (op.kind) {
      case "ground":
        g.fillStyle = op.color;
        g.fillRect(0, 0, laid.width, laid.height);
        break;
      case "glow": {
        const gradient = g.createRadialGradient(op.x, op.y, 0, op.x, op.y, op.r);
        gradient.addColorStop(0, rgba(op.color, op.alpha));
        gradient.addColorStop(1, rgba(op.color, 0));
        g.fillStyle = gradient;
        g.fillRect(0, 0, laid.width, laid.height);
        break;
      }
      case "rect":
        roundRect(g, op.x, op.y, op.w, op.h, op.r);
        g.fillStyle = op.color;
        g.fill();
        break;
      case "text":
        setFont(g, op.font);
        g.fillStyle = op.color;
        g.textAlign = op.anchor === "center" ? "center" : "left";
        g.textBaseline = op.anchor === "center" ? "middle" : "top";
        g.fillText(op.text, op.x, op.anchor === "center" ? op.y + 2 : op.y);
        break;
      case "chevron":
        g.strokeStyle = op.color;
        g.lineWidth = op.width;
        g.lineCap = "round";
        g.lineJoin = "round";
        g.beginPath();
        g.moveTo(op.x - op.size * 0.4, op.y - op.size * 0.7);
        g.lineTo(op.x + op.size * 0.4, op.y);
        g.lineTo(op.x - op.size * 0.4, op.y + op.size * 0.7);
        g.stroke();
        break;
      case "logo":
        if (logo) g.drawImage(logo, op.x, op.y, op.w, op.h);
        break;
    }
  }
  g.restore();
}

/**
 * A slide laid out in the art's letter on this canvas, as it is painted: the firm's mark only where the slide carries
 * it. What a preview foresees and what it paints come from here, as on OneJur's server.
 */
export function laySlide(g: Context, slide: ArtSlide, frame: ArtFrame): LaidSlide {
  return layoutSlide(slide, { ...frame, logo: carriesMark(frame) ? frame.logo : null }, canvasMeasure(g));
}

/**
 * A slide laid out and painted on `canvas`, which takes its size times `scale` (a preview on a screen draws fewer
 * pixels than the file, with the same layout); what did not fit comes back.
 */
export function drawSlide(
  canvas: HTMLCanvasElement | OffscreenCanvas,
  slide: ArtSlide,
  frame: ArtFrame,
  logo: Picture | null,
  scale = 1,
): LaidSlide {
  const g = canvas.getContext("2d") as Context | null;
  if (!g) throw new Error("no_canvas");
  const laid = laySlide(g, slide, frame);
  const width = Math.max(1, Math.round(laid.width * scale));
  const height = Math.max(1, Math.round(laid.height * scale));
  if (canvas.width !== width) canvas.width = width;
  if (canvas.height !== height) canvas.height = height;
  g.setTransform(width / laid.width, 0, 0, height / laid.height, 0, 0);
  paintSlide(g, laid, logo);
  g.setTransform(1, 0, 0, 1, 0, 0);
  return laid;
}
