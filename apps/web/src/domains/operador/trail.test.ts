import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { entityWord, keptFacts } from "./views/trail.ts";

const REAIS = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const db = path.resolve(__dirname, "..", "..", "..", "..", "..", "packages", "db");

/** The kinds of thing the database's functions write to the trail (the third argument of private.record_audit). */
function auditedTypes(): string[] {
  const files: string[] = [];
  const walk = (dir: string) => {
    for (const name of readdirSync(dir)) {
      const full = path.join(dir, name);
      if (statSync(full).isDirectory()) walk(full);
      else if (name.endsWith(".sql")) files.push(full);
    }
  };
  walk(path.join(db, "functions"));
  walk(path.join(db, "triggers"));
  const types = new Set<string>();
  for (const file of files) {
    const sql = readFileSync(file, "utf8");
    for (const m of sql.matchAll(/record_audit\(\s*'[^']+'\s*,\s*[^,]+,\s*'([a-z_]+)'/gu)) types.add(m[1]!);
  }
  return [...types].sort();
}

describe("the trail of what was done, in words", () => {
  it("names every kind of thing the database writes to the trail", () => {
    const types = auditedTypes();
    expect(types.length).toBeGreaterThan(50);
    expect(types.filter((type) => entityWord(type) === type)).toEqual([]);
    expect(entityWord("case")).toBe("Caso");
    expect(entityWord("nothing_like_it")).toBe("nothing_like_it");
  });

  it("says each kept value in people's form, and leaves out what it has no label for", () => {
    expect(
      keptFacts({
        reason: "Perdeu o aparelho",
        value_cents: 12_990,
        until: "2027-03-01",
        live: true,
        areas: ["civel", "trabalhista"],
        object_key: "x/y.pdf",
        limits: { assentos_max: 5 },
        note: null,
      }),
    ).toEqual([
      { key: "reason", label: "Motivo", value: "Perdeu o aparelho" },
      { key: "value_cents", label: "Valor", value: REAIS.format(129.9) },
      { key: "until", label: "Até", value: "01/03/2027" },
      { key: "live", label: "No ar", value: "Sim" },
      { key: "areas", label: "Áreas", value: "civel, trabalhista" },
    ]);
  });

  it("writes a moment on the Brasília clock and shortens a long list", () => {
    expect(keptFacts({ day: "2026-12-17T13:05:00Z" })).toEqual([
      { key: "day", label: "Dia", value: "17/12/2026 às 10:05" },
    ]);
    expect(keptFacts({ fields: ["a", "b", "c", "d", "e", "f", "g"] })).toEqual([
      { key: "fields", label: "Campos", value: "a, b, c, d, e e mais 2" },
    ]);
  });
});
