// The parts of a filing package a court's system takes (parity TB-072): a PDF cut at page boundaries under the
// system's limit, and a photo (JPEG or PNG) put on an A4 page as a PDF. Only pdf-lib, so the worker's one bundle runs
// it with no native module; compressing the images again waits for a service of the server (docs/PLANO.md F6).
import { PDFDocument } from "pdf-lib";

export const A4 = { width: 595.28, height: 841.89 } as const;

/** A photo on an A4 page, whole and upright as it came, fitted inside the page's margins of 18 points. */
export async function imageAsPdf(bytes: Uint8Array, mime: "image/jpeg" | "image/png"): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  const image = mime === "image/png" ? await pdf.embedPng(bytes) : await pdf.embedJpg(bytes);
  const page = pdf.addPage([A4.width, A4.height]);
  const room = { width: A4.width - 36, height: A4.height - 36 };
  const scale = Math.min(room.width / image.width, room.height / image.height, 1);
  const width = image.width * scale;
  const height = image.height * scale;
  page.drawImage(image, { x: (A4.width - width) / 2, y: (A4.height - height) / 2, width, height });
  return pdf.save();
}

async function pagesAsPdf(source: PDFDocument, indexes: number[]): Promise<Uint8Array> {
  const part = await PDFDocument.create();
  for (const page of await part.copyPages(source, indexes)) part.addPage(page);
  return part.save();
}

export interface SplitResult {
  /** The parts, in order, each within the limit unless it is a single page that alone exceeds it. */
  parts: Uint8Array[];
  /** The pages (from 0) that alone exceed the limit: they need compressing, a split cannot help. */
  oversized: number[];
}

/**
 * Splits a PDF into parts no larger than `maxBytes`, at page boundaries and
 * in order. Each page is measured once on its own; the parts are filled by
 * those measures and then checked at their real size, because pages that
 * share a font or an image weigh less together than apart.
 */
export async function splitPdfBySize(pdfBytes: Uint8Array, maxBytes: number): Promise<SplitResult> {
  if (pdfBytes.byteLength <= maxBytes) return { parts: [pdfBytes], oversized: [] };
  const source = await PDFDocument.load(pdfBytes, { ignoreEncryption: true });
  const count = source.getPageCount();

  const alone: number[] = [];
  for (let index = 0; index < count; index += 1) alone.push((await pagesAsPdf(source, [index])).byteLength);

  const groups: number[][] = [];
  let current: number[] = [];
  let weight = 0;
  for (let index = 0; index < count; index += 1) {
    const size = alone[index] ?? 0;
    if (current.length > 0 && weight + size > maxBytes) {
      groups.push(current);
      current = [];
      weight = 0;
    }
    current.push(index);
    weight += size;
  }
  if (current.length > 0) groups.push(current);

  const parts: Uint8Array[] = [];
  const oversized: number[] = [];
  // A group is checked at its real size; one that still exceeds the limit
  // (the measures apart undercount what a part carries once) is halved.
  const queue = [...groups];
  while (queue.length > 0) {
    const group = queue.shift();
    if (!group) break;
    const bytes = await pagesAsPdf(source, group);
    if (bytes.byteLength <= maxBytes || group.length === 1) {
      const first = group[0];
      if (bytes.byteLength > maxBytes && first !== undefined) oversized.push(first);
      parts.push(bytes);
      continue;
    }
    const middle = Math.ceil(group.length / 2);
    queue.unshift(group.slice(0, middle), group.slice(middle));
  }
  return { parts, oversized };
}
