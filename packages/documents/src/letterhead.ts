import {
  decodePDFRawStream,
  PDFArray,
  PDFDict,
  PDFDocument,
  PDFName,
  PDFNumber,
  PDFRawStream,
  PDFRef,
  PDFStream,
  rgb,
  StandardFonts,
  type PDFFont,
  type PDFPage,
} from "pdf-lib";

/**
 * The firm's letterhead as OneJur keeps it (parity ID-033, IA-062; the owner of ONE, 2026-11-25: "não é pra inventar,
 * mas sim copiar ... exatamente como o usuário enviou"): the firm's own paper, copied and never drawn again. A page of
 * it is drawn under every page OneJur writes for the firm, its first page under the first where the firm's first page
 * differs, and the text goes clear of its header and its footer.
 *
 * `readPdfPaper` takes the firm's PDF as it is, its first two pages; a page that holds the text of a document (lines
 * of a piece in its middle) has that text taken out and keeps everything else exactly where it was. A Word document
 * becomes such a PDF on OneJur's server (`@onejur/documents/office`), its body emptied first
 * (`@onejur/documents/letterhead-docx`). Each page is measured: where its printing lies (text, pictures and drawings,
 * followed through the page's content as a reader would draw it), the header being what is printed in the top 40% of
 * the page and the footer what is in the bottom 25%.
 *
 * `writeOnPaper` writes text on the paper, within its margins: the page of example a person confirms before OneJur
 * writes on the paper (F1), and the start of what F3 and F5 issue on it. Pure: no I/O, no clock.
 */

export type LetterheadMargins = { top: number; bottom: number; left: number; right: number };

/** The least room the text keeps from each edge, whatever the paper says. */
export const LEAST_MARGIN = { top: 56, bottom: 48, left: 48, right: 48 } as const;

/** Space between a band of the paper and the text. */
const CLEARANCE = 14;

type Matrix = [number, number, number, number, number, number];
const IDENTITY: Matrix = [1, 0, 0, 1, 0, 0];

const multiply = (m: Matrix, n: Matrix): Matrix => [
  m[0] * n[0] + m[1] * n[2],
  m[0] * n[1] + m[1] * n[3],
  m[2] * n[0] + m[3] * n[2],
  m[2] * n[1] + m[3] * n[3],
  m[4] * n[0] + m[5] * n[2] + n[4],
  m[4] * n[1] + m[5] * n[3] + n[5],
];

const apply = (m: Matrix, x: number, y: number): [number, number] => [
  m[0] * x + m[2] * y + m[4],
  m[1] * x + m[3] * y + m[5],
];

/**
 * A piece of a page's printing: its lowest and highest point, its leftmost one, whether it is text, and, for text the
 * page's own content shows (never a form it draws), the operation that shows it, which may be taken out.
 */
type Box = { low: number; high: number; left: number; text: boolean; shown?: Operation };

/** An operation of a content stream: its operator, its operands, and where it lies in the stream, operands first. */
type Operation = { operator: string; operands: (number | string)[]; start: number; end: number };

/** The tokens of a content stream: numbers, names, operators, and strings and arrays as single operands. */
function* operations(content: string): Generator<Operation> {
  const operands: (number | string)[] = [];
  let at = 0;
  // Where the operands of the operation being read begin.
  let start = -1;
  const length = content.length;
  while (at < length) {
    const char = content[at]!;
    if (start < 0 && char !== "%" && !/\s/.test(char)) start = at;
    if (/\s/.test(char)) {
      at += 1;
    } else if (char === "%") {
      while (at < length && content[at] !== "\n" && content[at] !== "\r") at += 1;
    } else if (char === "(") {
      // A string, its parentheses balanced and escaped ones skipped.
      let depth = 1;
      at += 1;
      while (at < length && depth > 0) {
        if (content[at] === "\\") at += 2;
        else {
          if (content[at] === "(") depth += 1;
          else if (content[at] === ")") depth -= 1;
          at += 1;
        }
      }
      operands.push("(string)");
    } else if (char === "<" && content[at + 1] === "<") {
      // A dictionary (of a marked content): its contents skipped.
      let depth = 0;
      while (at < length) {
        if (content.startsWith("<<", at)) {
          depth += 1;
          at += 2;
        } else if (content.startsWith(">>", at)) {
          depth -= 1;
          at += 2;
          if (depth === 0) break;
        } else at += 1;
      }
      operands.push("<<dict>>");
    } else if (char === "<") {
      const end = content.indexOf(">", at);
      at = end < 0 ? length : end + 1;
      operands.push("<hex>");
    } else if (char === "[") {
      // An array (of a TJ, a dash): one operand.
      let depth = 0;
      while (at < length) {
        const c = content[at]!;
        if (c === "(") {
          let inner = 1;
          at += 1;
          while (at < length && inner > 0) {
            if (content[at] === "\\") at += 2;
            else {
              if (content[at] === "(") inner += 1;
              else if (content[at] === ")") inner -= 1;
              at += 1;
            }
          }
          continue;
        }
        if (c === "[") depth += 1;
        if (c === "]") {
          depth -= 1;
          at += 1;
          if (depth === 0) break;
          continue;
        }
        at += 1;
      }
      operands.push("[array]");
    } else if (char === "/") {
      const match = /^\/[^\s/()<>[\]{}%]*/.exec(content.slice(at, at + 128));
      operands.push(match ? match[0] : "/");
      at += match ? match[0].length : 1;
    } else {
      const match = /^[^\s/()<>[\]{}%]+/.exec(content.slice(at, at + 64));
      const word = match ? match[0] : char;
      at += word.length;
      const value = Number(word);
      if (Number.isFinite(value) && /^[+-]?(\d+\.?\d*|\.\d+)$/.test(word)) {
        operands.push(value);
      } else if (word === "BI") {
        // An inline picture: its bytes run to the "EI" that ends them.
        const end = content.indexOf("EI", at);
        at = end < 0 ? length : end + 2;
        yield { operator: "BI", operands: [], start, end: at };
        operands.length = 0;
        start = -1;
      } else {
        yield { operator: word, operands: operands.splice(0), start, end: at };
        start = -1;
      }
    }
  }
}

const decoded = (stream: unknown): string => {
  if (stream instanceof PDFRawStream) return Buffer.from(decodePDFRawStream(stream).decode()).toString("latin1");
  if (stream instanceof PDFStream) return Buffer.from(stream.getContents()).toString("latin1");
  return "";
};

/** Where a page's printing lies: each piece's lowest and highest point, and whether it is text. */
function printedBoxes(
  pdf: PDFDocument,
  contents: string,
  resources: PDFDict | undefined,
  start: Matrix,
  depth = 0,
): Box[] {
  const boxes: Box[] = [];
  const stack: Matrix[] = [];
  let ctm = start;
  let tm: Matrix = IDENTITY;
  let tlm: Matrix = IDENTITY;
  let fontSize = 12;
  let leading = 0;
  let path: [number, number][] = [];
  const num = (value: number | string | undefined) => (typeof value === "number" ? value : 0);
  const push = (points: [number, number][], text: boolean, shown?: Operation) => {
    if (points.length === 0) return;
    const ys = points.map(([, y]) => y);
    const xs = points.map(([x]) => x);
    boxes.push({
      low: Math.min(...ys),
      high: Math.max(...ys),
      left: Math.min(...xs),
      text,
      ...(shown ? { shown } : {}),
    });
  };
  const xobjects = resources?.lookup(PDFName.of("XObject"));
  for (const operation of operations(contents)) {
    const { operator, operands } = operation;
    const [a, b, c, d, e, f] = operands.map(num);
    switch (operator) {
      case "q":
        stack.push(ctm);
        break;
      case "Q":
        ctm = stack.pop() ?? start;
        break;
      case "cm":
        ctm = multiply([a!, b!, c!, d!, e!, f!], ctm);
        break;
      case "BT":
        tm = IDENTITY;
        tlm = IDENTITY;
        break;
      case "Tf":
        fontSize = num(operands[1]) || fontSize;
        break;
      case "TL":
        leading = a!;
        break;
      case "Tm":
        tm = [a!, b!, c!, d!, e!, f!];
        tlm = tm;
        break;
      case "Td":
      case "TD":
        if (operator === "TD") leading = -b!;
        tlm = multiply([1, 0, 0, 1, a!, b!], tlm);
        tm = tlm;
        break;
      case "T*":
        tlm = multiply([1, 0, 0, 1, 0, -leading], tlm);
        tm = tlm;
        break;
      case "'":
      case '"':
      case "Tj":
      case "TJ": {
        // The quotes move to the next line first, then show it.
        if (operator === "'" || operator === '"') {
          tlm = multiply([1, 0, 0, 1, 0, -leading], tlm);
          tm = tlm;
        }
        const place = multiply(tm, ctm);
        push(
          [apply(place, 0, -0.2 * fontSize), apply(place, 0, 0.8 * fontSize)],
          true,
          depth === 0 && operation.start >= 0 ? operation : undefined,
        );
        break;
      }
      case "re":
        path.push(apply(ctm, a!, b!), apply(ctm, a! + c!, b! + d!));
        break;
      case "m":
      case "l":
        path.push(apply(ctm, a!, b!));
        break;
      case "c":
        path.push(apply(ctm, a!, b!), apply(ctm, c!, d!), apply(ctm, e!, f!));
        break;
      case "v":
      case "y":
        path.push(apply(ctm, a!, b!), apply(ctm, c!, d!));
        break;
      case "f":
      case "F":
      case "f*":
      case "S":
      case "s":
      case "B":
      case "B*":
      case "b":
      case "b*":
        push(path, false);
        path = [];
        break;
      case "n":
        path = [];
        break;
      case "BI":
        push([apply(ctm, 0, 0), apply(ctm, 1, 1), apply(ctm, 1, 0), apply(ctm, 0, 1)], false);
        break;
      case "Do": {
        const name = typeof operands[0] === "string" ? operands[0].slice(1) : "";
        const object = xobjects instanceof PDFDict ? pdf.context.lookup(xobjects.get(PDFName.of(name))) : undefined;
        if (!(object instanceof PDFStream)) break;
        const subtype = object.dict.lookup(PDFName.of("Subtype"));
        if (subtype === PDFName.of("Form") && depth < 3) {
          const matrix = object.dict.lookup(PDFName.of("Matrix"));
          const form: Matrix =
            matrix instanceof PDFArray && matrix.size() === 6
              ? (matrix.asArray().map((item) => (item instanceof PDFNumber ? item.asNumber() : 0)) as Matrix)
              : IDENTITY;
          const inner = object.dict.lookup(PDFName.of("Resources"));
          boxes.push(
            ...printedBoxes(
              pdf,
              decoded(object),
              inner instanceof PDFDict ? inner : resources,
              multiply(form, ctm),
              depth + 1,
            ),
          );
        } else {
          push([apply(ctm, 0, 0), apply(ctm, 1, 1), apply(ctm, 1, 0), apply(ctm, 0, 1)], false);
        }
        break;
      }
      default:
        break;
    }
  }
  return boxes;
}

// ---------- The firm's paper, copied ----------

/** How far the printing of a page of the paper comes in from each edge, and where the text goes on it. */
export type PaperMeasure = { header: number; footer: number; margins: LetterheadMargins };

export type PdfPaperReading =
  | {
      ok: true;
      /** The paper: the firm's first page and, when the file has one, its following page. */
      pdf: Uint8Array;
      pages: number;
      page: { width: number; height: number };
      first: PaperMeasure;
      rest: PaperMeasure;
      /** The text of a document was taken out of the paper's pages. */
      stripped: boolean;
      /** The fonts the paper's pages are written in, by their names. */
      fonts: string[];
    }
  | { ok: false; code: "not_pdf" | "empty" };

type PdfPage = ReturnType<PDFDocument["getPage"]>;

/** The content of a page as one text, with its resources. */
function contentOf(pdf: PDFDocument, page: PdfPage): { contents: string; resources?: PDFDict } {
  const raw = page.node.Contents();
  const streams = raw instanceof PDFArray ? raw.asArray().map((item) => pdf.context.lookup(item)) : [raw];
  const contents = streams
    .map((stream) => (stream instanceof PDFRef ? decoded(pdf.context.lookup(stream)) : decoded(stream)))
    .join("\n");
  return { contents, resources: page.node.Resources() };
}

const middleOf = (box: { low: number; high: number }) => (box.low + box.high) / 2;

/** A line of text of a page: its pieces at about the same height. */
type TextLine = { low: number; high: number; middle: number; left: number };

/**
 * The body of a document on a page of its paper: the lines of text in the middle of the page and those that follow
 * them closely above and below; null when the middle holds no more than a line (a mark of the paper, such as
 * "CONFIDENCIAL"). What is farther than the body's own spacing is the paper's header or footer, and stays.
 */
function bodyOf(boxes: readonly Box[], height: number): { low: number; high: number; left: number } | null {
  const lines: TextLine[] = [];
  for (const box of [...boxes].filter((item) => item.text).sort((a, b) => middleOf(b) - middleOf(a))) {
    const last = lines.at(-1);
    if (last && Math.abs(last.middle - middleOf(box)) < 2) {
      last.low = Math.min(last.low, box.low);
      last.high = Math.max(last.high, box.high);
      last.left = Math.min(last.left, box.left);
    } else {
      lines.push({ low: box.low, high: box.high, middle: middleOf(box), left: box.left });
    }
  }
  const seeds = lines.flatMap((line, index) =>
    line.middle >= height * 0.25 && line.middle <= height * 0.75 ? [index] : [],
  );
  if (seeds.length < 2) return null;
  const gaps = seeds
    .slice(1)
    .map((index, at) => lines[seeds[at]!]!.middle - lines[index]!.middle)
    .filter((gap) => gap > 0)
    .sort((a, b) => a - b);
  const spacing = gaps.length > 0 ? gaps[Math.floor(gaps.length / 2)]! : 16;
  const reach = Math.max(spacing * 2.2, 24);
  let first = seeds[0]!;
  let last = seeds.at(-1)!;
  while (
    first > 0 &&
    lines[first - 1]!.middle - lines[first]!.middle <= reach &&
    lines[first - 1]!.middle < height * 0.9
  ) {
    first -= 1;
  }
  while (
    last < lines.length - 1 &&
    lines[last]!.middle - lines[last + 1]!.middle <= reach &&
    lines[last + 1]!.middle > height * 0.08
  ) {
    last += 1;
  }
  const body = lines.slice(first, last + 1);
  return {
    low: Math.min(...body.map((line) => line.low)),
    high: Math.max(...body.map((line) => line.high)),
    left: Math.min(...body.map((line) => line.left)),
  };
}

/** The content with the operations that show the given text taken out, every other operation as it was. */
function withoutShown(contents: string, shown: readonly Operation[]): string {
  let out = contents;
  for (const operation of [...shown].sort((a, b) => b.start - a.start)) {
    const [aw, ac] = operation.operands;
    // A quote moves to the next line before it shows: the move stays, the text goes.
    const kept =
      operation.operator === "'"
        ? " T* "
        : operation.operator === '"' && typeof aw === "number" && typeof ac === "number"
          ? ` ${aw} Tw ${ac} Tc T* `
          : " ";
    out = out.slice(0, operation.start) + kept + out.slice(operation.end);
  }
  return out;
}

/** How far the printing comes in from the top and the bottom edge, and where the text goes clear of it. */
function measureOf(
  boxes: readonly Box[],
  height: number,
  body: { left: number } | null,
  base: LetterheadMargins | undefined,
): PaperMeasure {
  // What runs down the whole page (a stripe at its side) is no header nor footer.
  const bands = boxes.filter((box) => box.high - box.low < height * 0.95);
  const headerBoxes = bands.filter((box) => middleOf(box) > height * 0.6);
  const footerBoxes = bands.filter((box) => middleOf(box) < height * 0.25);
  const header = headerBoxes.length > 0 ? height - Math.min(...headerBoxes.map((box) => box.low)) : 0;
  const footer = footerBoxes.length > 0 ? Math.max(...footerBoxes.map((box) => box.high)) : 0;
  const side = body ? Math.min(Math.max(body.left, LEAST_MARGIN.left), 120) : 62;
  return {
    header: Math.round(header),
    footer: Math.round(footer),
    margins: {
      top: Math.round(Math.max(LEAST_MARGIN.top, base?.top ?? 0, header + CLEARANCE)),
      bottom: Math.round(Math.max(LEAST_MARGIN.bottom, base?.bottom ?? 0, footer + CLEARANCE)),
      left: Math.round(Math.max(LEAST_MARGIN.left, base?.left ?? side)),
      right: Math.round(Math.max(LEAST_MARGIN.right, base?.right ?? side)),
    },
  };
}

/** The fonts a page's resources name, without the mark of a subset ("ABCDEF+"). */
function fontsOf(pdf: PDFDocument, page: PdfPage): string[] {
  const names = new Set<string>();
  const seen = new Set<PDFDict>();
  // The page's own fonts, and those of the forms it draws (a suite writes a header or a box in one), a few deep.
  const walk = (resources: unknown, depth: number) => {
    const dict = resources instanceof PDFRef ? pdf.context.lookup(resources) : resources;
    if (!(dict instanceof PDFDict) || seen.has(dict) || depth > 3) return;
    seen.add(dict);
    const fonts = dict.lookup(PDFName.of("Font"));
    if (fonts instanceof PDFDict) {
      for (const value of fonts.values()) {
        const font = pdf.context.lookup(value);
        if (!(font instanceof PDFDict)) continue;
        // A font drawn by its own glyphs (Type3) has no BaseFont: its descriptor, or its own name, says which it is.
        const descriptor = font.lookup(PDFName.of("FontDescriptor"));
        const name = [
          font.lookup(PDFName.of("BaseFont")),
          descriptor instanceof PDFDict ? descriptor.lookup(PDFName.of("FontName")) : undefined,
          font.lookup(PDFName.of("Name")),
        ].find((item) => item instanceof PDFName);
        if (name instanceof PDFName) names.add(name.decodeText().replace(/^[A-Z]{6}\+/, ""));
      }
    }
    const xobjects = dict.lookup(PDFName.of("XObject"));
    if (!(xobjects instanceof PDFDict)) return;
    for (const value of xobjects.values()) {
      const object = pdf.context.lookup(value);
      if (object instanceof PDFStream && object.dict.lookup(PDFName.of("Subtype")) === PDFName.of("Form")) {
        walk(object.dict.get(PDFName.of("Resources")), depth + 1);
      }
    }
  };
  walk(page.node.Resources(), 0);
  return [...names];
}

/** A text of a content stream as the bytes of a stream: each character one byte, as it was read. */
const latin1 = (text: string): Uint8Array => Uint8Array.from(text, (char) => char.charCodeAt(0) & 0xff);

/**
 * The firm's paper from a PDF of it, copied as it is: its first page and, when it has one, its following page (a
 * Word document's first page may have a header of its own). A page that holds the text of a document has that text
 * taken out, everything else staying exactly where it was. Each page is measured: where its header ends and its
 * footer begins, and where the text goes clear of both, never closer than `base` (a Word document's own margins).
 */
export async function readPdfPaper(
  bytes: Uint8Array,
  options: { base?: LetterheadMargins } = {},
): Promise<PdfPaperReading> {
  let source: PDFDocument;
  try {
    source = await PDFDocument.load(bytes, { ignoreEncryption: false, updateMetadata: false });
  } catch {
    return { ok: false, code: "not_pdf" };
  }
  const count = Math.min(source.getPageCount(), 2);
  if (count === 0) return { ok: false, code: "not_pdf" };
  const size = source.getPage(0).getSize();
  let stripped = false;
  const measures: PaperMeasure[] = [];
  const fonts = new Set<string>();
  for (let index = 0; index < count; index += 1) {
    const page = source.getPage(index);
    const { height } = page.getSize();
    const { contents, resources } = contentOf(source, page);
    const boxes = printedBoxes(source, contents, resources, IDENTITY).filter((box) => box.high > 0 && box.low < height);
    if (index === 0 && boxes.length === 0) return { ok: false, code: "empty" };
    const body = bodyOf(boxes, height);
    let kept = boxes;
    if (body) {
      const taken = boxes.filter(
        (box) => box.text && box.shown && middleOf(box) >= body.low - 0.5 && middleOf(box) <= body.high + 0.5,
      );
      if (taken.length > 0) {
        const text = withoutShown(
          contents,
          taken.map((box) => box.shown!),
        );
        page.node.set(PDFName.of("Contents"), source.context.register(source.context.flateStream(latin1(text))));
        kept = boxes.filter((box) => !taken.includes(box));
        stripped = true;
      }
    }
    measures.push(measureOf(kept, height, body, options.base));
    for (const font of fontsOf(source, page)) fonts.add(font);
  }
  const paper = await PDFDocument.create();
  for (const page of await paper.copyPages(
    source,
    Array.from({ length: count }, (_, index) => index),
  )) {
    paper.addPage(page);
  }
  // The same paper gives the same bytes: no clock in the file.
  paper.setCreationDate(new Date(0));
  paper.setModificationDate(new Date(0));
  return {
    ok: true,
    pdf: await paper.save(),
    pages: count,
    page: { width: size.width, height: size.height },
    first: measures[0]!,
    rest: measures[count - 1]!,
    stripped,
    fonts: [...fonts].sort(),
  };
}

// ---------- Text on the paper ----------

/** A block of text written on the paper. */
export type PaperBlock =
  | { kind: "title"; text: string }
  | { kind: "heading"; text: string }
  | { kind: "paragraph"; text: string; indent?: boolean }
  /** Where a person signs: room for the signature, a line, and their name under it, with a line of detail. */
  | { kind: "signature"; name: string; detail?: string };

/** The paper as OneJur keeps it: its PDF (one or two pages) and the measure of its first page and of the others. */
export type KeptPaper = { pdf: Uint8Array; first: PaperMeasure; rest: PaperMeasure };

/** A4, in points. */
export const A4 = { width: 595.28, height: 841.89 } as const;

/**
 * A blank A4 sheet, for a firm that has not given its letterhead yet: what OneJur issues goes on it, with the firm's
 * name in the stamp at the foot, and never a letterhead drawn in the firm's place.
 */
export async function blankPaper(): Promise<KeptPaper> {
  const pdf = await PDFDocument.create();
  // White paper drawn on it: a page with no content cannot be laid under another.
  pdf
    .addPage([A4.width, A4.height])
    .drawRectangle({ x: 0, y: 0, width: A4.width, height: A4.height, color: rgb(1, 1, 1) });
  pdf.setCreationDate(new Date(0));
  pdf.setModificationDate(new Date(0));
  const measure: PaperMeasure = { header: 0, footer: 0, margins: { top: 72, bottom: 56, left: 64, right: 64 } };
  return { pdf: await pdf.save(), first: measure, rest: measure };
}

const SIZES = { title: 15, heading: 11.5, body: 10.5 } as const;
const LEADING = 1.42;
const INDENT = 28;
/** The room left to sign, and the line's width. */
const SIGN_ROOM = 44;
const SIGN_LINE = 240;

/**
 * The text a standard font writes: each character the font cannot encode is left out, never stopping the page. The
 * standard fonts write the Latin text of Portuguese whole.
 */
function writable(font: PDFFont, text: string): string {
  let out = "";
  for (const char of text.normalize("NFC")) {
    try {
      font.encodeText(char);
      out += char;
    } catch {
      // Left out: a character of another script, or an emoji.
    }
  }
  return out;
}

/** The lines a text takes within a width, broken between words; a word longer than the width stays whole. */
function wrap(font: PDFFont, size: number, text: string, width: number, firstIndent = 0): string[] {
  const lines: string[] = [];
  let line = "";
  for (const word of text.split(/\s+/u).filter(Boolean)) {
    const candidate = line ? `${line} ${word}` : word;
    const room = width - (lines.length === 0 ? firstIndent : 0);
    if (line && font.widthOfTextAtSize(candidate, size) > room) {
      lines.push(line);
      line = word;
    } else {
      line = candidate;
    }
  }
  if (line) lines.push(line);
  return lines;
}

/**
 * The blocks written on the firm's paper: its first page under the first page, its following page (or the first,
 * when it has one page) under the others, the text within each page's margins and carried to a new page at the
 * bottom one. The same input gives the same bytes: no clock in the file.
 */
export async function writeOnPaper(
  paper: KeptPaper,
  blocks: readonly PaperBlock[],
  meta: { title: string; producer: string },
  options: { foot?: number } = {},
): Promise<Uint8Array> {
  // Room kept above each page's bottom margin, for the stamp of what OneJur issues (`@onejur/documents/stamp`).
  const foot = Math.max(0, options.foot ?? 0);
  const pdf = await PDFDocument.create();
  const source = await PDFDocument.load(paper.pdf, { updateMetadata: false });
  const count = Math.min(source.getPageCount(), 2);
  const embedded = await pdf.embedPdf(paper.pdf, count > 1 ? [0, 1] : [0]);
  const firstPaper = embedded[0]!;
  const restPaper = embedded[embedded.length - 1]!;
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  pdf.setTitle(writable(regular, meta.title));
  pdf.setProducer(writable(regular, meta.producer));
  pdf.setCreator(writable(regular, meta.producer));
  pdf.setCreationDate(new Date(0));
  pdf.setModificationDate(new Date(0));

  const ink = rgb(0.1, 0.1, 0.12);
  let page!: PDFPage;
  let margins = paper.first.margins;
  let y = 0;
  const newPage = () => {
    const first = pdf.getPageCount() === 0;
    const under = first ? firstPaper : restPaper;
    margins = first ? paper.first.margins : paper.rest.margins;
    page = pdf.addPage([under.width, under.height]);
    page.drawPage(under, { x: 0, y: 0, width: under.width, height: under.height });
    y = under.height - margins.top;
  };
  const lines = (text: string, font: PDFFont, size: number, indent = 0) => {
    const width = page.getWidth() - margins.left - margins.right;
    const step = size * LEADING;
    wrap(font, size, writable(font, text), width, indent).forEach((line, index) => {
      if (y - step < margins.bottom + foot) newPage();
      page.drawText(line, { x: margins.left + (index === 0 ? indent : 0), y: y - size, size, font, color: ink });
      y -= step;
    });
  };

  newPage();
  for (const block of blocks) {
    if (block.kind === "title") {
      lines(block.text, bold, SIZES.title);
      y -= SIZES.body * 0.6;
    } else if (block.kind === "heading") {
      // A heading never stays alone at the foot of a page: it goes with two lines of what follows.
      if (y - (SIZES.heading + SIZES.body * 2) * LEADING - SIZES.body < margins.bottom + foot) newPage();
      y -= SIZES.body * 0.7;
      lines(block.text, bold, SIZES.heading);
      y -= SIZES.body * 0.25;
    } else if (block.kind === "signature") {
      // Room to sign, the line and the name under it, kept together on one page.
      const room = SIGN_ROOM + SIZES.body * LEADING * (block.detail ? 2 : 1) + SIZES.body;
      if (y - room < margins.bottom + foot) newPage();
      y -= SIGN_ROOM;
      const center = margins.left + (page.getWidth() - margins.left - margins.right) / 2;
      page.drawLine({
        start: { x: center - SIGN_LINE / 2, y },
        end: { x: center + SIGN_LINE / 2, y },
        thickness: 0.6,
        color: ink,
      });
      y -= SIZES.body * 0.4;
      for (const [text, font] of [
        [block.name, bold],
        [block.detail ?? "", regular],
      ] as const) {
        const line = writable(font, text);
        if (!line) continue;
        const width = font.widthOfTextAtSize(line, SIZES.body);
        page.drawText(line, { x: center - width / 2, y: y - SIZES.body, size: SIZES.body, font, color: ink });
        y -= SIZES.body * LEADING;
      }
      y -= SIZES.body * 0.45;
    } else {
      lines(block.text, regular, SIZES.body, block.indent ? INDENT : 0);
      y -= SIZES.body * 0.45;
    }
  }
  return pdf.save();
}
