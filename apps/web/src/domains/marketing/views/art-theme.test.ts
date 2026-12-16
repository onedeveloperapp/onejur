import { describe, expect, it } from "vitest";

import {
  artTheme,
  artThemes,
  autoArtTheme,
  contrast,
  LARGE_CONTRAST,
  offeredArtThemes,
  TEXT_CONTRAST,
} from "./art-theme.ts";

describe("the themes of a firm's art", () => {
  it("keep every word readable and the highlight readable as large letters, whatever the colour", () => {
    for (const color of ["#7a2e3a", "#f2c94c", "#1f6feb", "#ffffff", "#000000", "#2e7d32", null]) {
      for (const theme of Object.values(artThemes(color))) {
        if (!theme) continue;
        expect(contrast(theme.ink, theme.bg), `${color} ${theme.key} ink`).toBeGreaterThanOrEqual(TEXT_CONTRAST);
        expect(contrast(theme.muted, theme.bg), `${color} ${theme.key} muted`).toBeGreaterThanOrEqual(TEXT_CONTRAST);
        expect(contrast(theme.accent, theme.bg), `${color} ${theme.key} accent`).toBeGreaterThanOrEqual(LARGE_CONTRAST);
        expect(contrast(theme.onAccent, theme.accent), `${color} ${theme.key} pill`).toBeGreaterThanOrEqual(
          LARGE_CONTRAST,
        );
      }
    }
  });

  it("darken the firm's colour on the paper and lighten it on the night, keeping it where it already reads", () => {
    const themes = artThemes("#7a2e3a");
    expect(themes.claro!.accent).toBe("#7a2e3a");
    expect(themes.escuro!.accent).not.toBe("#7a2e3a");
    const yellow = artThemes("#f2c94c");
    expect(yellow.claro!.accent).not.toBe("#f2c94c");
    expect(yellow.escuro!.accent).toBe("#f2c94c");
  });

  it("offer Cor da marca only where words read on the colour", () => {
    expect(offeredArtThemes("#7a2e3a")).toEqual(["claro", "escuro", "marca"]);
    expect(artThemes("#7a2e3a").marca!.ink).toBe("#ffffff");
    // A middle grey reaches neither white nor near-black at 4.5:1.
    expect(offeredArtThemes("#787878")).toEqual(["claro", "escuro"]);
    expect(offeredArtThemes(null)).toEqual(["claro", "escuro"]);
  });

  it("pick Claro when the colour reads on the paper, Escuro otherwise", () => {
    expect(autoArtTheme("#7a2e3a")).toBe("claro");
    expect(autoArtTheme("#f2c94c")).toBe("escuro");
    expect(autoArtTheme(null)).toBe("claro");
    expect(autoArtTheme("not a colour")).toBe("claro");
  });

  it("follow the firm's choice, and OneJur's pick where the choice cannot be drawn", () => {
    expect(artTheme("#7a2e3a", "escuro").key).toBe("escuro");
    expect(artTheme("#7a2e3a", "marca").bg).toBe("#7a2e3a");
    expect(artTheme("#787878", "marca").key).toBe("claro");
    expect(artTheme(null, null).key).toBe("claro");
  });
});
