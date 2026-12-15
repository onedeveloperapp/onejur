// The logo (rule 14): the component reads the four masters and never redraws them, the masters are outlines a reader
// hears as the product's name, and every raster the brand's script derives from them is there at its exact size.
import { readFileSync } from "node:fs";
import path from "node:path";
import { BRAND } from "@onejur/content";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { Logo } from "./logo.tsx";

// Next gives an imported image as its address and size; Vite, under the tests, as an address alone.
vi.mock("../../public/brand/lockup-light.svg", () => ({ default: { src: "/l.svg", width: 292, height: 64 } }));
vi.mock("../../public/brand/lockup-dark.svg", () => ({ default: { src: "/d.svg", width: 292, height: 64 } }));
vi.mock("../../public/brand/mark-light.svg", () => ({ default: { src: "/ml.svg", width: 64, height: 64 } }));
vi.mock("../../public/brand/mark-dark.svg", () => ({ default: { src: "/md.svg", width: 64, height: 64 } }));

const WEB = path.resolve(__dirname, "..", "..");
const MASTERS = ["lockup-light.svg", "lockup-dark.svg", "mark-light.svg", "mark-dark.svg"];

/** A PNG's size, from its header: the width at byte 16, the height at byte 20. */
function pngSize(file: string): [number, number] {
  const bytes = readFileSync(path.join(WEB, file));
  return [bytes.readUInt32BE(16), bytes.readUInt32BE(20)];
}

describe("the logo", () => {
  it("shows the light surface's file in light mode and the dark one's under .dark, at the header's 27 px", () => {
    const html = renderToStaticMarkup(createElement(Logo));
    expect(html).toContain('role="img"');
    expect(html).toContain(`aria-label="${BRAND.name}"`);
    expect(html).toContain('width="123" height="27" viewBox="0 0 292 64"');
    expect(html).toContain('<image href="/l.svg" width="292" height="64" class="dark:hidden">');
    expect(html).toContain('<image href="/d.svg" width="292" height="64" class="hidden dark:inline">');
  });

  it("draws only the dark surface's file on the deep band, and the mark alone square", () => {
    const deep = renderToStaticMarkup(createElement(Logo, { tone: "contrast" }));
    expect(deep).not.toContain("/l.svg");
    expect(deep).toContain('<image href="/d.svg" width="292" height="64">');
    const mark = renderToStaticMarkup(createElement(Logo, { variant: "mark", className: "size-8" }));
    expect(mark).toContain('class="shrink-0 size-8" width="27" height="27" viewBox="0 0 64 64"');
    expect(mark).toContain("/ml.svg");
    expect(mark).toContain("/md.svg");
  });

  it("has four masters in outlines, with no font, raster or text, named for a reader, in an integer viewBox", () => {
    for (const name of MASTERS) {
      const svg = readFileSync(path.join(WEB, "public", "brand", name), "utf8");
      expect(svg, name).toContain('role="img"');
      expect(svg, name).toContain(`aria-label="${BRAND.name}"`);
      expect(svg, name).not.toMatch(/<text|<image|<style|font-family|@font-face|data:|href=/u);
      const box = /viewBox="0 0 (\d+) (\d+)"/u.exec(svg);
      expect(box, name).not.toBeNull();
      const [width, height] = [Number(box![1]), Number(box![2])];
      expect(height, name).toBe(64);
      // The mark is square; the lockup about 300 by 64 (docs/PLANO.md, "O logo provisório").
      if (name.startsWith("mark")) expect(width, name).toBe(64);
      else expect(width, name).toBeGreaterThanOrEqual(280);
      if (name.startsWith("lockup")) expect(width, name).toBeLessThanOrEqual(310);
    }
  });

  it("has every raster the brand's script derives, at its exact size", () => {
    expect(pngSize("public/brand/mark-512.png")).toEqual([512, 512]);
    expect(pngSize("public/brand/mark-192.png")).toEqual([192, 192]);
    expect(pngSize("public/brand/apple-touch-icon.png")).toEqual([180, 180]);
    // The home-screen tile is full bleed: no alpha, so iOS paints no black behind rounded corners (colour type 2, RGB).
    expect(readFileSync(path.join(WEB, "public/brand/apple-touch-icon.png"))[25]).toBe(2);
    expect(pngSize("extension/icon-128.png")).toEqual([128, 128]);
    for (const ico of ["public/brand/favicon-light.ico", "public/brand/favicon-dark.ico", "public/favicon.ico"]) {
      const bytes = readFileSync(path.join(WEB, ico));
      const count = bytes.readUInt16LE(4);
      const sizes = Array.from({ length: count }, (_, index) => bytes[6 + index * 16]);
      expect(sizes, ico).toEqual([16, 32, 48]);
    }
  });
});
