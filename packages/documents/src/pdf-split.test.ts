import assert from "node:assert/strict";
import test from "node:test";

import { PDFDocument } from "pdf-lib";
import sharp from "sharp";

import { A4, imageAsPdf, splitPdfBySize } from "./pdf-split.ts";

/** A picture that compresses like a photo does: noise, so its size follows its pixels. */
const noisy = (width: number, height: number, quality = 90) =>
  sharp({
    create: { width, height, channels: 3, background: "#808080", noise: { type: "gaussian", mean: 128, sigma: 35 } },
  })
    .jpeg({ quality })
    .toBuffer();

/** A PDF of `count` pages, each a little wider than the one before so the order can be read back. */
async function scannedPdf(count: number, pixels: [number, number] = [600, 800]): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  for (let index = 0; index < count; index += 1) {
    const page = pdf.addPage([400 + index * 10, 600]);
    page.drawImage(await pdf.embedJpg(await noisy(pixels[0], pixels[1])), { x: 0, y: 0, width: 400, height: 600 });
  }
  return pdf.save();
}

const widthsOf = async (parts: Uint8Array[]): Promise<number[]> => {
  const widths: number[] = [];
  for (const part of parts) {
    for (const page of (await PDFDocument.load(part)).getPages()) widths.push(Math.round(page.getWidth()));
  }
  return widths;
};

test("a photo becomes one A4 page, whole and fitted", async () => {
  const pdf = await PDFDocument.load(await imageAsPdf(await noisy(1200, 800), "image/jpeg"));
  const [page] = pdf.getPages();
  assert.equal(pdf.getPageCount(), 1);
  assert.deepEqual(
    [Math.round(page!.getWidth()), Math.round(page!.getHeight())],
    [Math.round(A4.width), Math.round(A4.height)],
  );
});

test("a PDF too large for one upload is split at page boundaries, in order, each part within the limit", async () => {
  const pdf = await scannedPdf(8);
  const limit = Math.ceil(pdf.byteLength / 3);
  const { parts, oversized } = await splitPdfBySize(pdf, limit);
  assert.ok(parts.length >= 3);
  assert.deepEqual(oversized, []);
  for (const part of parts) assert.ok(part.byteLength <= limit, `${part.byteLength} > ${limit}`);
  assert.deepEqual(await widthsOf(parts), [400, 410, 420, 430, 440, 450, 460, 470]);
});

test("a PDF already within the limit is left exactly as it is", async () => {
  const pdf = await scannedPdf(2);
  const { parts, oversized } = await splitPdfBySize(pdf, pdf.byteLength);
  assert.equal(parts.length, 1);
  assert.equal(parts[0], pdf);
  assert.deepEqual(oversized, []);
});

test("a page that alone exceeds the limit is named: a split cannot help it", async () => {
  const pdf = await scannedPdf(3);
  const { parts, oversized } = await splitPdfBySize(pdf, 2000);
  assert.equal(parts.length, 3);
  assert.deepEqual(oversized, [0, 1, 2]);
  assert.deepEqual(await widthsOf(parts), [400, 410, 420]);
});
