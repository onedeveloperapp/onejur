import { strFromU8, unzipSync } from "fflate";

/**
 * The words of a Word document, as a person reads them: its headers, its body and its footers, a paragraph per line
 * (docs/PLANO.md F1; parity ID-023). What a model reads of a paper of the firm that is no PDF nor photo. Pure but for
 * the unzipping, which never unpacks more than 40 MB; null when the bytes are no Word document.
 */
const MOST_UNPACKED = 40 * 1024 * 1024;
const PARTS = /^word\/(document|header\d*|footer\d*)\.xml$/u;
const ORDER = ["header", "document", "footer"];

const decode = (text: string): string =>
  text.replace(/&(#x[0-9a-fA-F]+|#\d+|lt|gt|amp|quot|apos);/gu, (whole, entity: string) => {
    if (entity.startsWith("#x")) return String.fromCodePoint(Number.parseInt(entity.slice(2), 16));
    if (entity.startsWith("#")) return String.fromCodePoint(Number.parseInt(entity.slice(1), 10));
    return { lt: "<", gt: ">", amp: "&", quot: '"', apos: "'" }[entity] ?? whole;
  });

function partText(xml: string): string[] {
  return xml
    .split(/<\/(?:\w+:)?p>/u)
    .map((paragraph) =>
      [...paragraph.matchAll(/<(?:\w+:)?t(?:\s[^>]*)?>([^<]*)<|<(?:\w+:)?(tab|br|cr)\b/gu)]
        .map((run) => (run[2] ? " " : decode(run[1] ?? "")))
        .join("")
        .replace(/\s+/gu, " ")
        .trim(),
    )
    .filter((line) => line !== "");
}

export function docxText(docx: Uint8Array, most = 100_000): string | null {
  let unpacked = 0;
  let files: Record<string, Uint8Array>;
  try {
    files = unzipSync(docx, {
      filter: (file) => {
        if (!PARTS.test(file.name)) return false;
        unpacked += file.originalSize;
        if (unpacked > MOST_UNPACKED) throw new Error("too_large");
        return true;
      },
    });
  } catch {
    return null;
  }
  if (!files["word/document.xml"]) return null;
  const kind = (name: string) => ORDER.findIndex((part) => name.startsWith(`word/${part}`));
  const lines = Object.keys(files)
    .sort((a, b) => kind(a) - kind(b) || a.localeCompare(b))
    .flatMap((name) => partText(strFromU8(files[name]!)));
  return lines.join("\n").slice(0, most);
}

/**
 * The paragraphs of a Word document's body, in order, without its headers and footers (parity IA-055: the document a
 * model is made of, read word for word by the app); empty ones left out. Null when the bytes are no Word document.
 */
export function docxParagraphs(docx: Uint8Array): string[] | null {
  let files: Record<string, Uint8Array>;
  let unpacked = 0;
  try {
    files = unzipSync(docx, {
      filter: (file) => {
        if (file.name !== "word/document.xml") return false;
        unpacked += file.originalSize;
        if (unpacked > MOST_UNPACKED) throw new Error("too_large");
        return true;
      },
    });
  } catch {
    return null;
  }
  const body = files["word/document.xml"];
  return body ? partText(strFromU8(body)) : null;
}
