import assert from "node:assert/strict";
import test from "node:test";

import jpeg from "jpeg-js";
import { PDFDocument } from "pdf-lib";

import { isFullChroma, postJpeg } from "./post-image.ts";
import { slidesPdf } from "./slides-pdf.ts";

/** A slide of two halves: a dark ground on the left, a coloured one on the right. */
function halves(width: number, height: number): Uint8ClampedArray {
  const rgba = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const at = (y * width + x) * 4;
      const left = x < width / 2;
      rgba[at] = left ? 20 : 122;
      rgba[at + 1] = left ? 20 : 46;
      rgba[at + 2] = left ? 22 : 58;
      rgba[at + 3] = 255;
    }
  }
  return rgba;
}

test("a slide becomes a JPEG of its size that keeps its colours whole", () => {
  const image = postJpeg(halves(64, 80), 64, 80);
  assert.equal(image.width, 64);
  assert.equal(image.height, 80);
  assert.equal(image.bytes[0], 0xff);
  assert.equal(image.bytes[1], 0xd8);
  assert.equal(image.bytes.at(-2), 0xff);
  assert.equal(image.bytes.at(-1), 0xd9);
  assert.equal(isFullChroma(image.bytes), true);
  const back = jpeg.decode(image.bytes, { useTArray: true });
  assert.equal(back.width, 64);
  // The coloured half comes back as it went, within what the compression moves.
  const at = (40 * 64 + 60) * 4;
  assert.ok(Math.abs(back.data[at]! - 122) < 8 && Math.abs(back.data[at + 1]! - 46) < 8);
});

test("a JPEG that subsamples its colours is told apart", () => {
  const image = postJpeg(halves(16, 16), 16, 16);
  const copy = image.bytes.slice();
  for (let i = 2; i < copy.length; i += 1) {
    if (copy[i] === 0xff && copy[i + 1] === 0xc0) {
      copy[i + 11] = 0x22;
      break;
    }
  }
  assert.equal(isFullChroma(copy), false);
});

test("the quality falls until the image fits, and an image that never fits is refused", () => {
  const rgba = new Uint8ClampedArray(96 * 96 * 4).map((_, i) => (i % 4 === 3 ? 255 : (i * 7919) % 256));
  const sharpest = postJpeg(rgba, 96, 96);
  const lighter = postJpeg(rgba, 96, 96, sharpest.bytes.byteLength - 1);
  assert.ok(lighter.bytes.byteLength < sharpest.bytes.byteLength);
  assert.throws(() => postJpeg(rgba, 96, 96, 200), /post_image_too_large/);
  assert.throws(() => postJpeg(rgba, 95, 96), /post_image_size/);
});

test("a carousel is one PDF with a page the size of each slide", async () => {
  const slides = [postJpeg(halves(40, 50), 40, 50), postJpeg(halves(40, 50), 40, 50)];
  const bytes = await slidesPdf(slides, { title: "Prazo do defeito", producer: "Produto" });
  const pdf = await PDFDocument.load(bytes);
  assert.equal(pdf.getPageCount(), 2);
  assert.deepEqual(pdf.getPage(1).getSize(), { width: 40, height: 50 });
  assert.equal(pdf.getTitle(), "Prazo do defeito");
  await assert.rejects(() => slidesPdf([], { producer: "Produto" }), /post_pdf_empty/);
});
