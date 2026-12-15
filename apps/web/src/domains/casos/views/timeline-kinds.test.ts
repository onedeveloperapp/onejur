// Every event the database writes on a case's timeline has its words: a kind with none is shown as "Algo mudou no caso",
// which tells the firm nothing (the walk of F10 met 32 such kinds on 2026-12-15). A kind built by concatenation
// ('case.order_' || ...) is read by its prefix: each of its completions is checked where it is written whole.
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { has } from "./words.ts";

const FUNCTIONS = path.resolve(__dirname, "../../../../../../packages/db/functions");

const files = (dir: string): string[] =>
  fs
    .readdirSync(dir, { withFileTypes: true })
    .flatMap((e) => (e.isDirectory() ? files(path.join(dir, e.name)) : [path.join(dir, e.name)]))
    .filter((f) => f.endsWith(".sql"));

describe("the case timeline's words", () => {
  it("name every kind of event written on a case", () => {
    const kinds = new Set<string>();
    for (const file of files(FUNCTIONS)) {
      const code = fs.readFileSync(file, "utf8").replace(/--[^\n]*/gu, " ");
      for (const m of code.matchAll(/record_event\(\s*'case'[^;]*?'(case\.[a-z_]+)'/gu)) {
        if (!m[1]!.endsWith("_")) kinds.add(m[1]!);
      }
    }
    expect(kinds.size).toBeGreaterThan(40);
    expect([...kinds].filter((kind) => !has(`timeline.kind.${kind}`)).sort()).toEqual([]);
  });
});
