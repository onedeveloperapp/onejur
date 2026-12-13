import { strToU8, zipSync } from "fflate";
import { writeDocxBody } from "./letterhead-docx.ts";

/**
 * A text of the library (a model, a paper a client signs) written as a Word document (parity IA-058; docs/PLANO.md
 * F5, the writer of Word on the server): a block per paragraph, a short line all in capitals a heading, the marks
 * (`[[OUTORGANTE]]`) kept as they are, so the file is the model, to be read, printed or changed in Word and sent back.
 * On A4 with the margins of a petition, or written into the firm's own Word letterhead, whose header, footer, page and
 * margins stay. Pure: the same text gives the same bytes.
 */

export type DocxBlock = { kind: "heading"; text: string } | { kind: "paragraph"; text: string; indent?: boolean };

const WORD_NS = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
const PACKAGE_NS = "http://schemas.openxmlformats.org/package/2006/relationships";
const OFFICE_NS = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const XML_HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
/** Every part of a package is dated the same: the same text is the same file. */
const PACKAGE_DATE = "2026-01-01T00:00:00";

/** A line that is a heading: no lower-case letter, at least one capital, 3 to 120 characters. */
const HEADING = /^[^a-zà-ÿ]{3,120}$/u;
/** An item of a list keeps the margin: "- ", "1. ", "a) ". */
const ITEM = /^\s*(?:[-*]|\d{1,2}[.)]|[a-z]\))\s+/u;
/** A mark OneJur fills, read as lower case when telling a heading: it is filled with names written so. */
const MARK = /\[\[[A-Z_]+\]\]/gu;

/** The blocks of a text: paragraphs apart by a blank line, each line of a paragraph kept apart. */
export function textBlocks(text: string): DocxBlock[] {
  const blocks: DocxBlock[] = [];
  for (const chunk of String(text ?? "")
    .replace(/\r\n?/gu, "\n")
    .split(/\n{2,}/u)) {
    const lines = chunk
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean);
    if (lines.length === 0) continue;
    const first = lines[0]!;
    const shape = first.replace(MARK, (mark) => mark.toLowerCase());
    if (lines.length === 1 && HEADING.test(shape) && /[A-ZÀ-Ý]/u.test(shape)) {
      blocks.push({ kind: "heading", text: first });
    } else {
      // A paragraph of running text takes the indent of its first line; an item keeps the margin.
      blocks.push({
        kind: "paragraph",
        text: lines.join("\n"),
        indent: lines.length === 1 && first.length > 90 && !ITEM.test(first),
      });
    }
  }
  return blocks;
}

/** A character XML 1.0 carries: the tab, the line feed, the carriage return and every other from the space on. */
const carried = (char: string): boolean => {
  const code = char.codePointAt(0) ?? 0;
  if (code === 0x09 || code === 0x0a || code === 0x0d) return true;
  return code >= 0x20 && code !== 0xfffe && code !== 0xffff && (code < 0xd800 || code > 0xdfff);
};

const escapeXml = (text: string): string =>
  Array.from(text).filter(carried).join("").replace(/&/gu, "&amp;").replace(/</gu, "&lt;").replace(/>/gu, "&gt;");

/** The run of a block's text: each line apart by a line break, each tab as Word's own. */
function runOf(text: string, bold: boolean): string {
  const parts: string[] = [];
  text.split("\n").forEach((line, index) => {
    if (index > 0) parts.push("<w:br/>");
    line.split("\t").forEach((piece, at) => {
      if (at > 0) parts.push("<w:tab/>");
      const written = escapeXml(piece);
      if (written !== "") parts.push(`<w:t xml:space="preserve">${written}</w:t>`);
    });
  });
  if (parts.length === 0) return "";
  return `<w:r>${bold ? "<w:rPr><w:b/><w:bCs/></w:rPr>" : ""}${parts.join("")}</w:r>`;
}

/**
 * A block as a paragraph of Word. In a document of its own a heading takes the document's heading style; on the
 * firm's letterhead, whose styles are the firm's, it is bold and kept with what follows, so nothing depends on a style
 * the firm's file may not have.
 */
function paragraphXml(block: DocxBlock, own: boolean): string {
  if (block.kind === "heading") {
    return own
      ? `<w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr>${runOf(block.text, false)}</w:p>`
      : `<w:p><w:pPr><w:keepNext/><w:spacing w:before="240" w:after="120"/></w:pPr>${runOf(block.text, true)}</w:p>`;
  }
  const properties = block.indent
    ? '<w:pPr><w:ind w:firstLine="709"/><w:jc w:val="both"/></w:pPr>'
    : '<w:pPr><w:jc w:val="both"/></w:pPr>';
  return `<w:p>${properties}${runOf(block.text, false)}</w:p>`;
}

/** Arial 12 in Portuguese, justified, a line and a half, as a petition is usually written; a heading in bold. */
const STYLES = `${XML_HEAD}<w:styles xmlns:w="${WORD_NS}"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:eastAsia="Arial" w:cs="Arial"/><w:sz w:val="24"/><w:szCs w:val="24"/><w:lang w:val="pt-BR" w:eastAsia="pt-BR" w:bidi="ar-SA"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="120" w:line="360" w:lineRule="auto"/><w:jc w:val="both"/></w:pPr></w:pPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style><w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/><w:keepLines/><w:spacing w:before="240" w:after="120"/><w:jc w:val="left"/><w:outlineLvl w:val="0"/></w:pPr><w:rPr><w:b/><w:bCs/></w:rPr></w:style></w:styles>`;

/** A Word document of blocks, on A4 with 3 cm at the top and the left and 2 cm at the right and the bottom. */
export function writeDocx(blocks: readonly DocxBlock[]): Uint8Array {
  // Word wants a paragraph in a body, an empty one included.
  const body = blocks.length > 0 ? blocks.map((block) => paragraphXml(block, true)).join("") : "<w:p/>";
  const document = `${XML_HEAD}<w:document xmlns:w="${WORD_NS}"><w:body>${body}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1701" w:right="1134" w:bottom="1134" w:left="1701" w:header="709" w:footer="709" w:gutter="0"/></w:sectPr></w:body></w:document>`;
  const files: Record<string, Uint8Array> = {
    "[Content_Types].xml": strToU8(
      `${XML_HEAD}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>`,
    ),
    "_rels/.rels": strToU8(
      `${XML_HEAD}<Relationships xmlns="${PACKAGE_NS}"><Relationship Id="rId1" Type="${OFFICE_NS}/officeDocument" Target="word/document.xml"/></Relationships>`,
    ),
    "word/document.xml": strToU8(document),
    "word/_rels/document.xml.rels": strToU8(
      `${XML_HEAD}<Relationships xmlns="${PACKAGE_NS}"><Relationship Id="rId1" Type="${OFFICE_NS}/styles" Target="styles.xml"/></Relationships>`,
    ),
    "word/styles.xml": strToU8(STYLES),
  };
  return zipSync(files, { level: 6, mtime: PACKAGE_DATE });
}

/** A text of the library as a Word document of its own. */
export function textDocx(text: string): Uint8Array {
  return writeDocx(textBlocks(text));
}

/**
 * A text of the library written into the firm's own Word letterhead: its body replaced by the text, its header, its
 * footer, its page and its margins as the firm wrote them. Null when the bytes are no Word document whose body can be
 * found, and the caller writes a document of its own instead.
 */
export function textOnLetterheadDocx(letterhead: Uint8Array, text: string): Uint8Array | null {
  const blocks = textBlocks(text);
  return writeDocxBody(letterhead, () =>
    blocks.length > 0 ? blocks.map((block) => paragraphXml(block, false)).join("") : "<w:p/>",
  );
}

/** A file name for a download: the model's name in plain letters, digits and hyphens, never empty. */
export function docxFileName(name: string, fallback: string): string {
  const plain = name
    .normalize("NFD")
    .replace(/[̀-ͯ]/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/gu, "-")
    .replace(/^-+|-+$/gu, "")
    .slice(0, 80)
    .replace(/-+$/u, "");
  return `${plain || fallback}.docx`;
}
