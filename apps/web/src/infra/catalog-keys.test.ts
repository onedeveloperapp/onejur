// The catalogs whole (docs/PLANO.md 4.6; parity SP-044, SP-045, PL-041): no line nobody says, no line the database
// names and no catalog has, no empty line, and no hint over 200 characters. A key the code writes is checked by the
// compiler (the catalog's keys are a type), so what is left to check is the other way round and the keys in SQL.
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const src = path.resolve(__dirname, "..");
const db = path.resolve(src, "..", "..", "..", "packages", "db");
const HINT_MAX = 200;

function files(dir: string, test: (name: string) => boolean): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return ["node_modules", "tests", "_gerado"].includes(entry.name) ? [] : files(full, test);
    return test(entry.name) ? [full] : [];
  });
}

const catalogs = files(src, (n) => n === "messages.pt-BR.json").map((file) => ({
  domain: path.basename(path.dirname(file)),
  lines: JSON.parse(fs.readFileSync(file, "utf8")) as Record<string, string>,
}));
const code = files(src, (n) => /\.(?:ts|tsx)$/u.test(n) && !n.includes(".test."))
  .map((file) => fs.readFileSync(file, "utf8"))
  .join("\n");
const sql = files(db, (n) => n.endsWith(".sql"))
  .map((file) => fs.readFileSync(file, "utf8"))
  .join("\n");
/**
 * Every quoted text of the SQL, read once: the closing quote of one may open the next, as a search for `'key'` would
 * find it. Searching the whole SQL once per line of every catalog took past the test's minute once the seeds grew.
 */
const sqlQuoted = new Set([...sql.matchAll(/'([^'\s]+)(?=')/gu)].map((m) => m[1]!));

/** Every quoted text of the code, and the fixed head and tail of every template, as `head${value}tail`. */
const quoted = new Set([...code.matchAll(/["'`]([a-zA-Z][\w.-]*)["'`]/gu)].map((m) => m[1]!));
const templates = [...code.matchAll(/`([a-z][\w.-]*)?\$\{[^`]*?\}([\w.-]*)`/gu)].map((m) => ({
  head: m[1] ?? "",
  tail: m[2] ?? "",
}));

/** Said in the code by its key (in its own domain) or by the domain and the key, or named by the database. */
function said(domain: string, key: string): boolean {
  const whole = `${domain}.${key}`;
  if (sqlQuoted.has(whole)) return true;
  return [key, whole].some(
    (name) =>
      quoted.has(name) ||
      templates.some(
        ({ head, tail }) =>
          (head.length > 2 || tail.length > 2) &&
          name.length > head.length + tail.length &&
          name.startsWith(head) &&
          name.endsWith(tail),
      ),
  );
}

describe("the catalogs", () => {
  it("have no line nobody says", () => {
    const spare = catalogs.flatMap(({ domain, lines }) =>
      Object.keys(lines)
        .filter((key) => !said(domain, key))
        .map((key) => `${domain}: ${key}`),
    );
    expect(spare).toEqual([]);
  });

  it("have every line the database names", () => {
    // The names of the AI's tasks and of the usage events are written the same way, and are no line of a catalog.
    const names = ["ai/tarefas.sql", "ref/usage_event_kinds.sql"]
      .map((file) => fs.readFileSync(path.join(db, "seeds", file), "utf8"))
      .join("\n");
    // A schema named as a domain (site: the firms' own sites, beside the public site's domain) names its tables,
    // kinds of work and actions with that name: those are the database's own things, never a line of the catalog.
    const schemas = new Set([...sql.matchAll(/create schema (?:if not exists )?([a-z_]+)/gu)].map((m) => m[1]!));
    const missing: string[] = [];
    for (const { domain, lines } of catalogs) {
      if (schemas.has(domain)) continue;
      for (const match of sql.matchAll(new RegExp(`'${domain}\\.([a-z_]+(?:\\.[a-z_]+)*)'`, "gu"))) {
        if (!(match[1]! in lines) && !names.includes(match[0])) missing.push(`${domain}.${match[1]}`);
      }
    }
    expect([...new Set(missing)]).toEqual([]);
  });

  it("have no empty line", () => {
    const empty = catalogs.flatMap(({ domain, lines }) =>
      Object.entries(lines)
        .filter(([, text]) => typeof text !== "string" || text.trim() === "")
        .map(([key]) => `${domain}: ${key}`),
    );
    expect(empty).toEqual([]);
  });

  it(`keep what is behind an "i" within ${HINT_MAX} characters`, () => {
    const hints = new Set([...code.matchAll(/\bhint=\{\s*(?:t|say|[a-z]+Words)\(\s*"([\w.]+)"/gu)].map((m) => m[1]!));
    expect(hints.size).toBeGreaterThan(5);
    const long = catalogs.flatMap(({ domain, lines }) =>
      Object.entries(lines)
        .filter(([key, text]) => (hints.has(key) || /(?:^|[._])hint$/u.test(key)) && text.length > HINT_MAX)
        .map(([key, text]) => `${domain}: ${key} (${text.length})`),
    );
    expect(long).toEqual([]);
  });
});
