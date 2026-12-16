import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { ArtFont } from "../views/art-layout.ts";
import { ART_WIDTHS_FONT, artWidths } from "./art-widths.ts";

const FONTS = new URL("../../../../public/assets/fonts/", import.meta.url);

describe("artWidths", () => {
  it("was measured from the letter the art draws with: a new letter needs `node scripts/art-widths.mjs` again", () => {
    const file = new URL(ART_WIDTHS_FONT.file, FONTS);
    expect(createHash("sha256").update(readFileSync(file)).digest("hex")).toBe(ART_WIDTHS_FONT.sha256);
  });

  it("measures as the canvas does: wider with weight, size and tracking, and with each character", () => {
    const measure = artWidths();
    const body: ArtFont = { size: 58, weight: 500, tracking: 0 };
    const title: ArtFont = { size: 176, weight: 800, tracking: -0.025 };
    expect(measure("cancelado", body)).toBeGreaterThan(0);
    expect(measure("cancelado?", body)).toBeGreaterThan(measure("cancelado", body));
    expect(measure("cancelado", { ...body, weight: 800 })).toBeGreaterThan(measure("cancelado", body));
    expect(measure("cancelado", { ...body, size: 116 })).toBeCloseTo(measure("cancelado", body) * 2, 5);
    expect(measure("SALVE", { size: 44, weight: 700, tracking: 0.14 })).toBeGreaterThan(
      measure("SALVE", { size: 44, weight: 700, tracking: 0 }),
    );
    // The cover's line is 936 px: "cancelado?" does not fit it, "Cancelou" does (the walk of 2026-12-08).
    expect(measure("cancelado?", title)).toBeGreaterThan(936);
    expect(measure("Cancelou", title)).toBeLessThan(936);
  });

  it("counts a character it lacks as the widest it has, never as nothing", () => {
    const measure = artWidths();
    const font: ArtFont = { size: 58, weight: 500, tracking: 0 };
    expect(measure("中", font)).toBeGreaterThanOrEqual(measure("W", font));
  });
});
