import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  brandColorOf,
  contrast,
  drawsOnLight,
  fitLogo,
  INK,
  LOGO_BOX,
  PAPER,
  pngSize,
  readHex,
  wordsOn,
} from "@onejur/documents/brand";

/** An image of `width` x `height` pixels, each given by `paint`. */
const pixels = (width: number, height: number, paint: (x: number, y: number) => [number, number, number, number]) => {
  const data = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) data.set(paint(x, y), (y * width + x) * 4);
  }
  return data;
};

describe("the main colour of a logo", () => {
  it("is the most frequent colour that is no ground", () => {
    // A navy mark beside a little red, on white with a black word.
    const data = pixels(100, 50, (x, y) =>
      y < 10 ? [0, 0, 0, 255] : x < 60 ? [20, 40, 120, 255] : x < 70 ? [200, 30, 30, 255] : [255, 255, 255, 255],
    );
    const color = brandColorOf(data, 100, 50);
    assert.ok(color);
    const rgb = readHex(color)!;
    assert.ok(Math.abs(rgb.r - 20) <= 1 && Math.abs(rgb.g - 40) <= 1 && Math.abs(rgb.b - 120) <= 1, color);
  });

  it("leaves out what is see-through, and says none for a logo in black, white and grey", () => {
    const hidden = pixels(20, 20, () => [200, 30, 30, 10]);
    assert.equal(brandColorOf(hidden, 20, 20), null);
    const plain = pixels(20, 20, (x) =>
      x < 10 ? [0, 0, 0, 255] : x < 15 ? [128, 128, 128, 255] : [255, 255, 255, 255],
    );
    assert.equal(brandColorOf(plain, 20, 20), null);
  });
});

describe("the contrast", () => {
  it("measures it as WCAG does, and puts on a fill the words that read", () => {
    assert.equal(Math.round(contrast("#000000", "#ffffff")), 21);
    assert.equal(contrast("#777777", "#777777"), 1);
    assert.equal(wordsOn("#14287a"), PAPER);
    assert.equal(wordsOn("#f5d90a"), INK);
    assert.equal(drawsOnLight("#14287a"), true);
    assert.equal(drawsOnLight("#f5d90a"), false);
  });

  it("reads a colour only as #rrggbb", () => {
    assert.deepEqual(readHex("#0A1b2C"), { r: 10, g: 27, b: 44 });
    assert.equal(readHex("0a1b2c"), null);
    assert.equal(readHex("#abc"), null);
  });
});

describe("the logo OneJur keeps", () => {
  it("is drawn to fit the box, never enlarged", () => {
    assert.deepEqual(fitLogo(2000, 600), { width: 800, height: 240 });
    assert.deepEqual(fitLogo(600, 1200), { width: 200, height: 400 });
    assert.deepEqual(fitLogo(300, 100), { width: 300, height: 100 });
    assert.ok(fitLogo(5000, 1).width <= LOGO_BOX.width);
  });

  it("is a PNG whose header says its size", () => {
    // The signature, then the IHDR chunk: its length, its name, the width and the height.
    const png = Uint8Array.from([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52, 0, 0, 0x03, 0x20, 0, 0, 0,
      0xf0, 8, 6, 0, 0, 0,
    ]);
    assert.deepEqual(pngSize(png), { width: 800, height: 240 });
    assert.equal(
      pngSize(Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0])),
      null,
    );
    assert.equal(pngSize(png.slice(0, 20)), null);
  });
});
