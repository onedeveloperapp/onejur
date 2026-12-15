// What a person reads (rule 18; docs/PLANO.md 2): Portuguese, plain, with no dash (— or –), no exclamation mark, no
// emoji and none of the banned words, in every catalog of a domain and in the text the screens write; and the product
// named OneJur in this spelling, through {brand} in the catalogs. The operator's console is exempt from the copy rules.
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { BRAND, withBrand } from "@onejur/content";

const src = path.resolve(__dirname, "..");
const BANNED = ["desbloqueie", "potencialize", "sem esforço", "soluções inovadoras"];
// © stays on purpose (the site's footer), though Unicode counts it among the pictographs.
const EMOJI = /(?!\u00A9)\p{Extended_Pictographic}/u;
// The name written before 2026-12-10 (Onejuri) is a wrong name too. A lowercase onejur stays: it is the domain.
const WRONG_NAMES = /\b(?:ONE|Onejur|ONEJUR|One [Jj]ur|One[Jj]uri|Onej[uú]ri|ONEJURI|onejuri)\b/u;

function files(dir: string, test: (name: string) => boolean): string[] {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === "node_modules" ? [] : files(full, test);
    return test(entry.name) ? [full] : [];
  });
}

/** The texts a person reads in a screen's file: JSX text, and the attributes a reader hears or sees. */
function visibleTexts(source: string): string[] {
  const withoutComments = source.replace(/\/\*[\s\S]*?\*\//gu, "").replace(/^\s*\/\/.*$/gmu, "");
  // Only the text right after a tag, up to the next tag: never a stretch of code between a comparison and a generic.
  const jsxText = [...withoutComments.matchAll(/<\/?[A-Za-z][\w.:-]*(?:\s[^<>]*)?>([^<>{}]*[\p{L}][^<>{}]*)</gu)].map(
    (m) => m[1]!.trim(),
  );
  const attributes = [...withoutComments.matchAll(/\b(?:alt|aria-label|placeholder|title)="([^"]+)"/gu)].map(
    (m) => m[1]!,
  );
  const literals = [...withoutComments.matchAll(/"([^"\n]*\s[^"\n]*[\p{L}]{3,}[^"\n]*)"/gu)]
    .map((m) => m[1]!)
    .filter((text) => /[áéíóúâêôãõç]|\b(?:o|a|os|as|de|do|da|não|com|para|um|uma)\b/u.test(text));
  return [...jsxText, ...attributes, ...literals].filter(Boolean);
}

function problems(text: string): string[] {
  const found: string[] = [];
  if (/[—–]/u.test(text)) found.push("a dash");
  if (text.includes("!")) found.push("an exclamation mark");
  if (EMOJI.test(text)) found.push("an emoji");
  for (const word of BANNED) if (text.toLowerCase().includes(word)) found.push(`"${word}"`);
  if (WRONG_NAMES.test(text)) found.push("the product's name misspelled (write {brand} in a catalog, OneJur in code)");
  return found;
}

describe("the copy a person reads", () => {
  it("has no dash, exclamation mark, emoji, banned word or misspelled name on any screen outside the operator's console", () => {
    // The pages, the kit and every domain's views: wherever a .tsx writes what a person reads.
    const screens = [
      ...files(path.join(src, "app"), (n) => n.endsWith(".tsx")),
      ...files(path.join(src, "ui"), (n) => n.endsWith(".tsx")),
      ...files(path.join(src, "domains"), (n) => n.endsWith(".tsx")),
    ].filter((f) => !f.includes(`${path.sep}admin${path.sep}`));
    expect(screens.length).toBeGreaterThan(0);
    const found: string[] = [];
    for (const file of screens) {
      for (const text of visibleTexts(fs.readFileSync(file, "utf8"))) {
        for (const problem of problems(text)) found.push(`${path.relative(src, file)}: "${text}" has ${problem}`);
      }
    }
    expect(found).toEqual([]);
  });

  it("has none of them in any catalog, a domain's or the kit's, and names the product only as {brand}", () => {
    const catalogs = [
      ...files(path.join(src, "domains"), (n) => n === "messages.pt-BR.json"),
      ...files(path.join(src, "ui"), (n) => n === "messages.pt-BR.json"),
    ];
    expect(catalogs.length).toBeGreaterThan(1);
    const found: string[] = [];
    for (const file of catalogs) {
      const walk = (value: unknown, key: string) => {
        if (typeof value === "string") {
          for (const problem of problems(value)) found.push(`${path.relative(src, file)} ${key}: ${problem}`);
          if (value.includes(BRAND.name)) found.push(`${path.relative(src, file)} ${key}: write {brand}, not the name`);
        } else if (value && typeof value === "object") {
          for (const [k, v] of Object.entries(value)) walk(v, key ? `${key}.${k}` : k);
        }
      };
      walk(JSON.parse(fs.readFileSync(file, "utf8")), "");
    }
    expect(found).toEqual([]);
  });

  it("names the product OneJur in the platform's data: the AI's instructions and the seeds' words (IA-A18)", () => {
    // A comment may cite the product the platform came from; the text a model or a person reads may not.
    const seeds = files(path.resolve(src, "..", "..", "..", "packages", "db", "seeds"), (n) => n.endsWith(".sql"));
    expect(seeds.length).toBeGreaterThan(3);
    const found: string[] = [];
    for (const file of seeds) {
      fs.readFileSync(file, "utf8")
        .split("\n")
        .forEach((line, index) => {
          const text = line.replace(/--.*$/u, "");
          if (WRONG_NAMES.test(text)) found.push(`${path.basename(file)}:${index + 1}`);
        });
    }
    expect(found).toEqual([]);
  });

  it("writes the name through {brand}", () => {
    expect(withBrand("O {brand} leva cada caso.")).toBe("O OneJur leva cada caso.");
    expect(problems(withBrand(BRAND.description))).toEqual([]);
  });
});
