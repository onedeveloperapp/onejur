import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";

/**
 * The firm's Word letterhead made ready to be copied (parity ID-033, IA-062; the owner of ONE, 2026-11-25: "não é pra
 * inventar, mas sim copiar ... exatamente como o usuário enviou, a não ser que seja um arquivo que tenha conteúdo, aí
 * desconsidere o conteúdo"). OneJur's server turns the document into a PDF with the office suite
 * (`@onejur/documents/office`) and keeps that PDF as the firm's paper (`@onejur/documents/letterhead`); before, the
 * document's body is emptied here, so what comes out is the paper and nothing else.
 *
 * - `letterheadPagesDocx` keeps every part of the document (its headers and footers with their pictures, shapes and
 *   colours, its styles, its page and margins) and writes its body again as two empty pages: the first page, whose
 *   header may be its own, and a following one. What the body anchors on the page (a picture or a box laid on it, as
 *   some letterheads are made) stays, its own text out; everything else of the body (the text of a piece, a table)
 *   goes.
 * - `docxPageMargins` reads where the document puts its text, so OneJur never writes closer to the edges than the firm.
 * - `docxFonts` names the fonts the letterhead writes in, and `missingFonts` says which of them the server had no font
 *   for, nor one of the same measure: there the copy may differ a little from what Word draws, and the person is told
 *   so, with the way to an exact one (the PDF Word saves).
 * - `docxHeaderPicture` finds the largest picture of the headers: the firm's logo, where the firm has none yet.
 *
 * Pure but for the unzipping, which never unpacks more than 40 MB: no I/O, no clock. Runs in the browser too.
 */

/** The most a letterhead's parts may unpack to: its pictures are a few megabytes. */
const MOST_UNPACKED = 40 * 1024 * 1024;

const TWIPS_PER_POINT = 20;
const EMU_PER_POINT = 12700;

/** The same document gives the same bytes: every part dated the same. */
const PACKAGE_DATE = "2026-01-01T00:00:00";

/** The parts of a package that `wanted` names, never more than the limit unpacked; null when it is no package. */
function unpack(docx: Uint8Array, wanted: (name: string) => boolean): Record<string, Uint8Array> | null {
  let unpacked = 0;
  try {
    return unzipSync(docx, {
      filter: (file) => {
        if (!wanted(file.name)) return false;
        unpacked += file.originalSize;
        if (unpacked > MOST_UNPACKED) throw new Error("too_large");
        return true;
      },
    });
  } catch {
    return null;
  }
}

const decode = (text: string): string =>
  text.replace(/&(#x[0-9a-fA-F]+|#\d+|lt|gt|amp|quot|apos);/gu, (whole, entity: string) => {
    if (entity.startsWith("#x")) return String.fromCodePoint(Number.parseInt(entity.slice(2), 16));
    if (entity.startsWith("#")) return String.fromCodePoint(Number.parseInt(entity.slice(1), 10));
    return { lt: "<", gt: ">", amp: "&", quot: '"', apos: "'" }[entity] ?? whole;
  });

/** An attribute of a tag, with or without a prefix. */
function attribute(attributes: string, name: string): string | null {
  const found = new RegExp(`(?:^|\\s)(?:[A-Za-z_][\\w.-]*:)?${name}\\s*=\\s*("([^"]*)"|'([^']*)')`, "u").exec(
    attributes,
  );
  return found ? decode(found[2] ?? found[3] ?? "") : null;
}

/** The children of an element's inside, each whole: their open tag's name and their text. */
function childrenOf(inside: string): { name: string; xml: string }[] {
  const children: { name: string; xml: string }[] = [];
  const tag = /<(\/?)((?:[A-Za-z_][\w.-]*:)?[A-Za-z_][\w.-]*)\b[^>]*?(\/?)>|<!--[\s\S]*?-->|<\?[\s\S]*?\?>/gu;
  let depth = 0;
  let start = -1;
  let name = "";
  for (const match of inside.matchAll(tag)) {
    if (match[2] === undefined) continue;
    const closing = match[1] === "/";
    const selfClosed = match[3] === "/";
    if (!closing && depth === 0) {
      start = match.index;
      name = match[2];
    }
    if (closing) depth -= 1;
    else if (!selfClosed) depth += 1;
    if (depth === 0 && start >= 0) {
      children.push({ name, xml: inside.slice(start, match.index + match[0].length) });
      start = -1;
    }
  }
  return children;
}

/**
 * The firm's own document with its body written again by `write`, from what its body was (without the last
 * section's properties, which stay after it): every other part as the firm wrote it. Null when the bytes are no Word
 * document whose body can be found, or whose prefix for Word's names is not `w`.
 */
export function writeDocxBody(docx: Uint8Array, write: (inside: string) => string): Uint8Array | null {
  const files = unpack(docx, () => true);
  const source = files?.["word/document.xml"];
  if (!files || !source) return null;
  const document = strFromU8(source);
  const opening = /<(\w+:)?body\b[^>]*>/u.exec(document);
  const closing = document.lastIndexOf(`</${opening?.[1] ?? ""}body>`);
  if (!opening || closing < 0) return null;
  // A document whose prefix for Word's names is not `w` still names them so: what is written uses `w`.
  if (!/xmlns:w\s*=/u.test(document.slice(0, opening.index))) return null;
  const inside = document.slice(opening.index + opening[0].length, closing);
  const sections = [...inside.matchAll(/<(?:\w+:)?sectPr\b[\s\S]*?<\/(?:\w+:)?sectPr>/gu)];
  const last = sections.at(-1);
  const section = last?.[0] ?? "";
  // The body's own last section is its last child; a section inside a paragraph is that paragraph's.
  const trailing = last !== undefined && inside.slice(last.index + section.length).trim() === "";
  const body = write(trailing && last ? inside.slice(0, last.index) : inside) + (trailing ? section : "");
  files["word/document.xml"] = strToU8(
    document.slice(0, opening.index + opening[0].length) + body + document.slice(closing),
  );
  return zipSync(files, { level: 6, mtime: PACKAGE_DATE });
}

/** A paragraph of the body that lays something on the page (a picture or a box anchored to it), without its text. */
function anchoredOnly(paragraph: string): string | null {
  if (!/<(?:\w+:)?anchor\b|<(?:\w+:)?pict\b/u.test(paragraph)) return null;
  // The text of a box laid on the page is the paper's; the paragraph's own text is the document's.
  return paragraph
    .split(/(<(?:\w+:)?txbxContent\b[\s\S]*?<\/(?:\w+:)?txbxContent>)/u)
    .map((part, index) => (index % 2 === 1 ? part : part.replace(/<((?:\w+:)?t)(?:\s[^>]*)?>[^<]*<\/\1>/gu, "")))
    .join("");
}

/**
 * The document with its body made two empty pages, the first page's anchored pictures and boxes kept; null when it
 * is no Word document whose body can be found.
 */
export function letterheadPagesDocx(docx: Uint8Array): Uint8Array | null {
  return writeDocxBody(docx, (inside) => {
    const kept = childrenOf(inside)
      .filter((child) => /(^|:)p$/u.test(child.name))
      .flatMap((child) => {
        const anchored = anchoredOnly(child.xml);
        return anchored ? [anchored] : [];
      });
    // An empty paragraph after the break: the suite gives a page only to a break that something follows.
    return (kept.length > 0 ? kept.join("") : "<w:p/>") + '<w:p><w:r><w:br w:type="page"/></w:r></w:p><w:p/>';
  });
}

/** Where the document puts its text, from each edge, in points; null when it is no Word document. */
export function docxPageMargins(docx: Uint8Array): { top: number; bottom: number; left: number; right: number } | null {
  const files = unpack(docx, (name) => name === "word/document.xml");
  const document = files?.["word/document.xml"];
  if (!document) return null;
  const xml = strFromU8(document);
  const section = [...xml.matchAll(/<(?:\w+:)?sectPr\b[\s\S]*?<\/(?:\w+:)?sectPr>/gu)].at(-1)?.[0] ?? "";
  const margin = /<(?:\w+:)?pgMar\b([^>]*)\/?>/u.exec(section)?.[1] ?? "";
  const twips = (name: string, fallback: number) => {
    const value = Number.parseFloat(attribute(margin, name) ?? "");
    return Math.abs(Number.isFinite(value) ? value : fallback) / TWIPS_PER_POINT;
  };
  return {
    top: twips("top", 1440),
    bottom: twips("bottom", 1440),
    left: twips("left", 1440),
    right: twips("right", 1440),
  };
}

/**
 * The fonts the letterhead writes its text in: the font each run of its headers and footers that shows text names, or
 * the document's own (its default, or the theme's it names) for a run that names none.
 */
export function docxFonts(docx: Uint8Array): string[] {
  const files = unpack(
    docx,
    (name) =>
      /^word\/(header|footer)\d*\.xml$/u.test(name) || name === "word/styles.xml" || name === "word/theme/theme1.xml",
  );
  if (!files) return [];
  const fonts = new Set<string>();
  const theme = files["word/theme/theme1.xml"] ? strFromU8(files["word/theme/theme1.xml"]) : "";
  const themed = (which: string | null): string | null => {
    if (!which) return null;
    const block = new RegExp(
      `<(?:\\w+:)?${which.startsWith("major") ? "majorFont" : "minorFont"}>[\\s\\S]*?<\\/(?:\\w+:)?(?:major|minor)Font>`,
      "u",
    ).exec(theme)?.[0];
    return block ? attribute(/<(?:\w+:)?latin\b([^>]*)\/?>/u.exec(block)?.[1] ?? "", "typeface") : null;
  };
  const named = (attributes: string): string | null =>
    attribute(attributes, "ascii") ?? attribute(attributes, "hAnsi") ?? themed(attribute(attributes, "asciiTheme"));

  const styles = files["word/styles.xml"] ? strFromU8(files["word/styles.xml"]) : "";
  const defaults = /<(?:\w+:)?docDefaults[\s\S]*?<\/(?:\w+:)?docDefaults>/u.exec(styles)?.[0] ?? "";
  const own = named(/<(?:\w+:)?rFonts\b([^>]*)\/?>/u.exec(defaults)?.[1] ?? "");

  for (const [name, bytes] of Object.entries(files)) {
    if (!/^word\/(header|footer)\d*\.xml$/u.test(name)) continue;
    const xml = strFromU8(bytes);
    for (const run of xml.matchAll(/<(?:\w+:)?r\b[^>]*>([\s\S]*?)<\/(?:\w+:)?r>/gu)) {
      const inner = run[1] ?? "";
      const text = /<(?:\w+:)?t\b[^>]*>([^<]*)</u.exec(inner)?.[1] ?? "";
      if (text.trim() === "") continue;
      // A run that names no font writes in the document's own.
      const font = named(/<(?:\w+:)?rFonts\b([^>]*)\/?>/u.exec(inner)?.[1] ?? "") ?? own;
      if (font) fonts.add(font);
    }
  }
  return [...fonts].sort((a, b) => a.localeCompare(b));
}

/**
 * A font's name to compare by: no spaces, no case, no weight or style after a hyphen or a comma, and no maker's mark
 * a PDF adds to it (Times New Roman is written "TimesNewRomanPSMT").
 */
const keyOf = (font: string): string =>
  font
    .split(/[-,]/u)[0]!
    .replace(/\s+/gu, "")
    .toLowerCase()
    .replace(/(psmt|mt)$/u, "");

/**
 * The fonts of the same measure the server writes in the place of Microsoft's (the office suite's image carries them,
 * docs/PLANO.md 9.12 item 12.16): the text keeps its width, so nothing moves.
 */
const SAME_MEASURE: Record<string, string> = {
  arial: "liberationsans",
  helvetica: "liberationsans",
  timesnewroman: "liberationserif",
  times: "liberationserif",
  couriernew: "liberationmono",
  courier: "liberationmono",
  calibri: "carlito",
  cambria: "caladea",
};

/**
 * Of the fonts the letterhead asks for, those the copy was not written in, nor in one of the same measure: there the
 * server wrote another font, and the text in it may sit a little off.
 */
export function missingFonts(requested: readonly string[], written: readonly string[]): string[] {
  const used = new Set(written.map(keyOf));
  return requested.filter((font) => {
    const key = keyOf(font);
    if (used.has(key)) return false;
    const same = SAME_MEASURE[key];
    return !(same && used.has(same));
  });
}

/** The relationships of a part: its ids and where they point. */
function relationships(xml: string | undefined): Map<string, string> {
  const found = new Map<string, string>();
  if (!xml) return found;
  for (const match of xml.matchAll(/<(?:\w+:)?Relationship\b([^>]*)\/?>/gu)) {
    const attributes = match[1] ?? "";
    const id = attribute(attributes, "Id");
    const target = attribute(attributes, "Target");
    if (id && target && attribute(attributes, "TargetMode") !== "External") found.set(id, target);
  }
  return found;
}

/** A target relative to `word/`, as a part's name. */
function partOf(target: string): string {
  const clean = target.replace(/^\/+/u, "");
  if (clean.startsWith("word/")) return clean;
  const parts: string[] = ["word"];
  for (const piece of clean.split("/")) {
    if (piece === "..") parts.pop();
    else if (piece && piece !== ".") parts.push(piece);
  }
  return parts.join("/");
}

const PICTURE_MIMES: Record<string, "image/png" | "image/jpeg"> = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
};

/**
 * The largest picture of the document's headers, by its size on the page (a PNG or a JPEG; a drawing of Word's own
 * is no picture): the firm's logo as its letterhead shows it. Null when the headers have none, or it is no Word
 * document.
 */
export function docxHeaderPicture(docx: Uint8Array): { bytes: Uint8Array; mime: "image/png" | "image/jpeg" } | null {
  const files = unpack(
    docx,
    (name) =>
      /^word\/header\d*\.xml$/u.test(name) ||
      /^word\/_rels\/header\d*\.xml\.rels$/u.test(name) ||
      name.startsWith("word/media/"),
  );
  if (!files) return null;
  let best: { part: string; area: number } | null = null;
  for (const [name, bytes] of Object.entries(files)) {
    const header = /^word\/(header\d*)\.xml$/u.exec(name)?.[1];
    if (!header) continue;
    const rels = relationships(
      files[`word/_rels/${header}.xml.rels`] ? strFromU8(files[`word/_rels/${header}.xml.rels`]!) : undefined,
    );
    const xml = strFromU8(bytes);
    // A picture of DrawingML: its extent, then its blip; of VML: its shape's style, then its image data.
    const pictures =
      /<(?:\w+:)?extent\b([^>]*)\/?>|<(?:\w+:)?shape\b([^>]*)>|<(?:\w+:)?(blip|imagedata)\b([^>]*)\/?>/gu;
    let size = 0;
    for (const match of xml.matchAll(pictures)) {
      if (match[1] !== undefined) {
        const cx = Number(attribute(match[1], "cx"));
        const cy = Number(attribute(match[1], "cy"));
        size = Number.isFinite(cx) && Number.isFinite(cy) ? (cx / EMU_PER_POINT) * (cy / EMU_PER_POINT) : 0;
      } else if (match[2] !== undefined) {
        const style = attribute(match[2], "style") ?? "";
        const width = /width:\s*([\d.]+)pt/u.exec(style);
        const height = /height:\s*([\d.]+)pt/u.exec(style);
        size = width && height ? Number(width[1]) * Number(height[1]) : 0;
      } else {
        const id = attribute(match[4] ?? "", "embed") ?? attribute(match[4] ?? "", "id");
        const target = id ? rels.get(id) : undefined;
        if (!target || size <= 0) continue;
        const part = partOf(target);
        if (!PICTURE_MIMES[part.split(".").pop()?.toLowerCase() ?? ""] || !files[part]) continue;
        if (!best || size > best.area) best = { part, area: size };
      }
    }
  }
  if (!best) return null;
  return { bytes: files[best.part]!, mime: PICTURE_MIMES[best.part.split(".").pop()!.toLowerCase()]! };
}
