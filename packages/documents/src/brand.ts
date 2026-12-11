/**
 * The firm's brand (parity ID-032; ONE's 0258): its logo, as OneJur keeps it for the pages and documents a client
 * sees, and its main colour, read from the logo by a rule (never a model's guess) and confirmed or changed by the
 * person. The colour goes on icons, bars and fills; the words on a fill of it take the text colour its contrast allows
 * (WCAG 2.1, 1.4.3 and 1.4.11).
 *
 * Pure, for the browser too: the browser draws the logo the firm sent into a PNG that fits LOGO_BOX and reads its
 * colour with this rule, and the worker checks the PNG's size from its own header (pngSize).
 */

export const BRAND_RULE = "marca-v1";

/** How large OneJur keeps a logo: it fits this box, never enlarged. */
export const LOGO_BOX = { width: 800, height: 400 } as const;

/** The colour of words on a light ground, and the light words on a dark fill. */
export const INK = "#1a1a1f";
export const PAPER = "#ffffff";

const hex = (value: number): string =>
  Math.round(Math.max(0, Math.min(255, value)))
    .toString(16)
    .padStart(2, "0");
export const toHex = (r: number, g: number, b: number): string => `#${hex(r)}${hex(g)}${hex(b)}`;

/** A colour written `#rrggbb`, or null. */
export function readHex(value: unknown): { r: number; g: number; b: number } | null {
  if (typeof value !== "string" || !/^#[0-9a-fA-F]{6}$/.test(value.trim())) return null;
  const text = value.trim().slice(1);
  return {
    r: Number.parseInt(text.slice(0, 2), 16),
    g: Number.parseInt(text.slice(2, 4), 16),
    b: Number.parseInt(text.slice(4, 6), 16),
  };
}

/** The relative luminance of a colour (WCAG 2.1). */
export function luminance(color: string): number {
  const rgb = readHex(color);
  if (!rgb) return 0;
  const channel = (value: number) => {
    const s = value / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(rgb.r) + 0.7152 * channel(rgb.g) + 0.0722 * channel(rgb.b);
}

/** The contrast between two colours, from 1 to 21. */
export function contrast(a: string, b: string): number {
  const one = luminance(a);
  const other = luminance(b);
  return (Math.max(one, other) + 0.05) / (Math.min(one, other) + 0.05);
}

/** The words on a fill of the colour: the light ones or the dark ones, whichever reads better. */
export const wordsOn = (fill: string): string => (contrast(fill, PAPER) >= contrast(fill, INK) ? PAPER : INK);

/** Whether the colour may draw icons and bars on a light ground (3:1, WCAG 2.1, 1.4.11). */
export const drawsOnLight = (color: string): boolean => contrast(color, PAPER) >= 3;

/**
 * The main colour of a logo, from its pixels (RGBA, row by row): the most frequent colour that is no ground (white,
 * black, grey, or see-through), each colour taken by a coarse bucket and answered as the average of its bucket. Null
 * when the logo has none (a logo in black and white). Pure.
 */
export function brandColorOf(rgba: Uint8Array, width: number, height: number): string | null {
  const buckets = new Map<number, { count: number; r: number; g: number; b: number }>();
  const pixels = Math.min(width * height, Math.floor(rgba.length / 4));
  for (let index = 0; index < pixels; index += 1) {
    const offset = index * 4;
    const r = rgba[offset]!;
    const g = rgba[offset + 1]!;
    const b = rgba[offset + 2]!;
    const alpha = rgba[offset + 3]!;
    if (alpha < 128) continue;
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    // A ground: nearly white, nearly black, or grey (little saturation).
    if (max > 245 && min > 235) continue;
    if (max < 28) continue;
    if (max - min < 32) continue;
    const key = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4);
    const bucket = buckets.get(key) ?? { count: 0, r: 0, g: 0, b: 0 };
    bucket.count += 1;
    bucket.r += r;
    bucket.g += g;
    bucket.b += b;
    buckets.set(key, bucket);
  }
  let best: { count: number; r: number; g: number; b: number } | null = null;
  for (const bucket of buckets.values()) if (!best || bucket.count > best.count) best = bucket;
  // A colour of a few stray pixels is none.
  if (!best || best.count < Math.max(4, pixels * 0.002)) return null;
  return toHex(best.r / best.count, best.g / best.count, best.b / best.count);
}

export const LOGO_MIMES = ["image/png", "image/jpeg", "image/webp", "image/svg+xml"] as const;

/** The width and height a PNG's header says (its IHDR chunk), or null when the bytes are no PNG. */
export function pngSize(bytes: Uint8Array): { width: number; height: number } | null {
  const signature = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (bytes.length < 24 || signature.some((value, index) => bytes[index] !== value)) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (String.fromCharCode(bytes[12]!, bytes[13]!, bytes[14]!, bytes[15]!) !== "IHDR") return null;
  const width = view.getUint32(16);
  const height = view.getUint32(20);
  // A size the database cannot hold (over 2^31 - 1) is no PNG's: the format caps both sides there.
  return width > 0 && height > 0 && width <= 0x7fffffff && height <= 0x7fffffff ? { width, height } : null;
}

/** The size a logo is drawn at to fit LOGO_BOX, never enlarged. */
export function fitLogo(width: number, height: number): { width: number; height: number } {
  const scale = Math.min(1, LOGO_BOX.width / width, LOGO_BOX.height / height);
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}
