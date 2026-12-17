/**
 * Small text and address helpers shared by the readers and the checks.
 */

/** The long dashes, written by their code points so no source file carries one. */
const DASHES = new RegExp(`\\s*[${String.fromCodePoint(0x2013)}${String.fromCodePoint(0x2014)}]\\s*`, "g");

/** Lower case, no accents, single spaces: two texts compared as they read. */
export function fold(text: unknown): string {
  return String(text ?? "")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/­/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

/** Lower case, no accents, single spaces and no space before punctuation. */
export function comparable(text: unknown): string {
  return fold(text)
    .replace(/\s+([.,;:?!)\]])/g, "$1")
    .replace(/([([])\s+/g, "$1");
}

/** How many words a text has: runs of characters with a letter or a digit. */
export function words(text: unknown): number {
  return String(text ?? "")
    .split(/\s+/)
    .filter((word) => /[\p{L}\p{N}]/u.test(word)).length;
}

/** A text cut to `max` characters, with an ellipsis. */
export function clip(text: unknown, max = 80): string {
  const value = String(text ?? "")
    .replace(/\s+/g, " ")
    .trim();
  return value.length > max ? `${value.slice(0, max - 1).trimEnd()}…` : value;
}

/** "a, b e c". */
export function listedPt(items: string[]): string {
  return items.length <= 1 ? items.join("") : `${items.slice(0, -1).join(", ")} e ${items[items.length - 1]}`;
}

/**
 * A vendor's text (Google's audit titles, its error messages) made fit for a
 * person in OneJur: no long dash, no exclamation mark, no markdown backticks.
 */
export function plain(text: unknown): string {
  return String(text ?? "")
    .replace(DASHES, ", ")
    .replace(/!/g, ".")
    .replace(/`/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** The same address, normalized for comparisons: no fragment; scheme, host and default port as URL writes them. */
export function normalizeUrl(url: string, base?: string): string | null {
  try {
    const parsed = new URL(url, base);
    parsed.hash = "";
    return parsed.href;
  } catch {
    return null;
  }
}

/** The path and query of an address, as robots.txt rules match them. */
export function pathOf(url: string): string {
  try {
    const parsed = new URL(url);
    return `${parsed.pathname || "/"}${parsed.search}`;
  } catch {
    return "/";
  }
}

/** How a page is named in the report: its path on the site, or the whole address on another site. */
export function labelOf(url: string, origin: string | null): string {
  try {
    const parsed = new URL(url);
    return parsed.origin === origin ? `${parsed.pathname || "/"}${parsed.search}` : parsed.href;
  } catch {
    return String(url);
  }
}

/** The origin of an address, or null. */
export function originOf(url: string): string | null {
  try {
    return new URL(url).origin;
  } catch {
    return null;
  }
}
