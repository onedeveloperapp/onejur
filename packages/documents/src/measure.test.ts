import assert from "node:assert/strict";
import test from "node:test";

import { PDFDocument } from "pdf-lib";

import { measureFile } from "./measure.ts";

async function smallPdf(pages: number): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  for (let index = 0; index < pages; index += 1)
    pdf.addPage([595.28, 841.89]).drawText(`Pagina ${index + 1}`, { x: 60, y: 760 });
  return pdf.save();
}

/** Bytes as text and back, one character per byte (TextDecoder's "latin1" is windows-1252, which moves 0x80 to 0x9f). */
const latin1 = (text: string): Uint8Array => Uint8Array.from([...text].map((char) => char.charCodeAt(0)));

test("the measure of a file: its hash, its size, what it is, and the pages of a PDF", async () => {
  const pdf = await smallPdf(2);
  const measured = await measureFile(pdf);
  assert.match(measured.sha256, /^[0-9a-f]{64}$/u);
  assert.equal(measured.bytes, pdf.byteLength);
  assert.equal(measured.detectedMime, "application/pdf");
  assert.equal(measured.pages, 2);
  assert.equal((await measureFile(pdf)).sha256, measured.sha256);

  // A photo has no pages; the hash of nothing is the known one.
  const photo = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46, 0x49, 0x46, 0, 1]);
  assert.deepEqual(
    { ...(await measureFile(photo)), sha256: "" },
    { sha256: "", bytes: 12, detectedMime: "image/jpeg", pages: null, width: null, height: null },
  );
  assert.deepEqual(await measureFile(new Uint8Array()), {
    sha256: "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
    bytes: 0,
    detectedMime: null,
    pages: null,
    width: null,
    height: null,
  });

  // A PNG says its size in its header; a PDF and a photo say none.
  const png = Uint8Array.from([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52, 0, 0, 3, 0x20, 0, 0, 1, 0x90,
  ]);
  assert.deepEqual(
    { width: (await measureFile(png)).width, height: (await measureFile(png)).height },
    { width: 800, height: 400 },
  );
  assert.equal(measured.width, null);

  // It says it is a PDF and cannot be read: kept as a PDF, with no pages.
  const damaged = await measureFile(latin1("%PDF-1.7\nnada que se leia"));
  assert.equal(damaged.detectedMime, "application/pdf");
  assert.equal(damaged.pages, null);

  // A protected PDF says so in its trailer (`/Encrypt`). Its structure may still be read, and its pages even counted,
  // but what is in them is not: it is kept as a PDF with no pages, so that nothing cuts it or sends it on as if it
  // could be read.
  const plain = await (await PDFDocument.load(pdf)).save({ useObjectStreams: false });
  const text = Array.from(plain, (byte) => String.fromCharCode(byte)).join("");
  const at = text.lastIndexOf("trailer");
  assert.ok(at > 0, "the PDF was saved with a plain trailer");
  const marked = latin1(text.slice(0, at) + text.slice(at).replace("<<", "<< /Encrypt 1 0 R"));
  assert.equal((await measureFile(marked)).detectedMime, "application/pdf");
  assert.equal((await measureFile(marked)).pages, null);
  assert.equal((await measureFile(plain)).pages, 2);
});
