// A catalog's line said with the values it names (docs/PLANO.md 4.6): fill() throws on a {name} the call does not give,
// so a line said with no values at all, when it names one, breaks the whole page on the server. The task's page of
// /admin/ia did it twice (a form's template for the version written and for the paths a schema lost), and no test saw
// it, because the page never rendered before its read was fixed (the walk of F2, 2026-12-11). A template an island
// fills passes its placeholder through by name: t("task.f_saved", { version: "{version}" }).
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const src = path.resolve(__dirname, "..");

function files(dir: string, test: (name: string) => boolean): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === "node_modules" ? [] : files(full, test);
    return test(entry.name) ? [full] : [];
  });
}

/** The values a line names, but the brand, which fill() puts in by itself. */
function named(text: string): string[] {
  return [...text.matchAll(/\{([a-z][a-zA-Z0-9]*)\}/gu)].map((m) => m[1]!).filter((name) => name !== "brand");
}

describe("the lines of the catalogs", () => {
  it("are never said with no values when they name one", () => {
    // A key two catalogs share is flagged only when every one of them names a value: the call may be either's.
    const lines = new Map<string, string[][]>();
    for (const catalog of files(src, (n) => n === "messages.pt-BR.json")) {
      for (const [key, text] of Object.entries(
        JSON.parse(fs.readFileSync(catalog, "utf8")) as Record<string, unknown>,
      )) {
        if (typeof text === "string") lines.set(key, [...(lines.get(key) ?? []), named(text)]);
      }
    }
    const sources = files(src, (n) => /\.tsx?$/u.test(n) && !n.includes(".test."));
    expect(sources.length).toBeGreaterThan(10);
    const found: string[] = [];
    for (const file of sources) {
      const source = fs.readFileSync(file, "utf8");
      for (const call of source.matchAll(/\b(?:t|[a-z]+Words)\(\s*"([a-z0-9_.]+)"\s*\)/gu)) {
        const said = lines.get(call[1]!);
        if (said?.length && said.every((names) => names.length > 0)) {
          found.push(`${path.relative(src, file)}: ${call[1]} names ${said[0]!.join(", ")}`);
        }
      }
    }
    expect(found).toEqual([]);
  });

  it("never use a syntax fill() does not read", () => {
    // fill() puts in {name} and nothing else: a plural written as ICU ({count, plural, ...}) went out as it was
    // written, braces and all (the team's card of who goes to hearings, the walk of F6, 2026-12-14). A count is said
    // by two keys, one and many.
    const found: string[] = [];
    for (const catalog of files(src, (n) => n === "messages.pt-BR.json")) {
      for (const [key, text] of Object.entries(
        JSON.parse(fs.readFileSync(catalog, "utf8")) as Record<string, unknown>,
      )) {
        if (typeof text === "string" && /\{[a-z][a-zA-Z0-9]*\s*,/u.test(text)) {
          found.push(`${path.relative(src, catalog)}: ${key}`);
        }
      }
    }
    expect(found).toEqual([]);
  });
});
