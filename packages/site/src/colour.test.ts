import assert from "node:assert/strict";
import { test } from "node:test";

import { contrast, darkenTo, mix, paletteOf, WHITE } from "./colour.ts";

test("contrast follows WCAG: black on white is 21, a colour on itself is 1", () => {
  assert.equal(Math.round(contrast("#000000", "#ffffff")), 21);
  assert.equal(contrast("#1f5f4a", "#1f5f4a"), 1);
});

test("a light colour is darkened in its hue until white words read on it", () => {
  const yellow = "#f2c94c";
  assert.ok(contrast(yellow, WHITE) < 4.5);
  const strong = darkenTo(yellow, WHITE);
  assert.ok(contrast(strong, WHITE) >= 4.5, strong);
});

test("every pair of the palette reaches 4.5:1 where words sit", () => {
  for (const colour of ["#1F5F4A", "#f2c94c", "#7fd3ff", "#ff0000", "#000000", "not a colour"]) {
    const p = paletteOf(colour);
    assert.ok(contrast(p.strong, WHITE) >= 4.5, `${colour} strong on white`);
    assert.ok(contrast(p.strong, p.tint) >= 4.5, `${colour} strong on tint`);
    assert.ok(contrast(p.muted, p.tint) >= 4.5, `${colour} muted on tint`);
    assert.ok(contrast(p.ink, p.tint) >= 4.5, `${colour} ink on tint`);
  }
});

test("mix goes from one colour to the other", () => {
  assert.equal(mix("#000000", "#ffffff", 0), "#000000");
  assert.equal(mix("#000000", "#ffffff", 1), "#ffffff");
});
