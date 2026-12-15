#!/usr/bin/env node
/**
 * The harness's check of packages/db (docs/PLANO.md 4.8 and 11), run by the pre-commit and pre-push hooks and by
 * the CI. It refuses:
 * - a BOM in any file of packages/db (the checksum would differ here and in the CI);
 * - a numbered migration that defines a function, procedure, trigger or policy;
 * - two numbered migrations with one number, or a numbered file whose number NUMEROS.md does not show;
 * - a change, removal or rename of a numbered migration that origin/main already has: what main has may be applied
 *   on the free project, so a change is a new migration;
 * - a `date` column in what an api function returns as a table: the app's client makes it a Date at midnight UTC,
 *   while the pages read a day as its text (YYYY-MM-DD), so a day leaves the database as text.
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import {
  DB_DIR,
  MIGRATIONS_DIR,
  MIGRATION_RE,
  ROOT,
  forbiddenInMigration,
  listMigrations,
  readReservations,
} from "./db/lib.mjs";

const problems = [];
const walk = (dir) =>
  fs.existsSync(dir)
    ? fs
        .readdirSync(dir, { withFileTypes: true })
        .flatMap((e) => (e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)]))
    : [];

for (const file of walk(DB_DIR)) {
  const head = fs.readFileSync(file).subarray(0, 3);
  if (head[0] === 0xef && head[1] === 0xbb && head[2] === 0xbf)
    problems.push(`${path.relative(ROOT, file)} starts with a BOM: save it as UTF-8 without one.`);
}

for (const name of fs.existsSync(MIGRATIONS_DIR) ? fs.readdirSync(MIGRATIONS_DIR) : []) {
  if (name === "NUMEROS.md") continue;
  if (!MIGRATION_RE.test(name))
    problems.push(`packages/db/migrations/${name}: a migration is named NNNN_assunto.sql by npm run db:new.`);
}

// E16: the product's name never in a database identifier (a rename is a change of data, never of 300 migrations).
// Comments and quoted text may name it; the code may not. Text quoted by dollars with a tag of data ($prompt$, $note$,
// $schema$, $json$: the instructions of an AI task, a note) is quoted text; a function's body, between two bare dollars, is code.
for (const file of walk(DB_DIR).filter((f) => f.endsWith(".sql"))) {
  const code = fs
    .readFileSync(file, "utf8")
    .replace(/\/\*[\s\S]*?\*\//gu, " ")
    .replace(/--[^\n]*/gu, " ")
    .replace(/\$(prompt|note|schema|json)\$[\s\S]*?\$\1\$/gu, "''")
    .replace(/'(?:[^']|'')*'/gu, "''");
  if (/onejur|\bone_/iu.test(code)) {
    problems.push(`${path.relative(ROOT, file)} names the product in an identifier: use a neutral name (E16).`);
  }
}

// A day leaves the database as text: postgres.js turns a `date` column into a Date, and `String(day).slice(0, 10)` of a
// Date is "Tue Dec 15", which the books' pages met on 2026-12-15. A jsonb result already carries text.
for (const file of walk(path.join(DB_DIR, "functions", "api")).filter((f) => f.endsWith(".sql"))) {
  const code = fs.readFileSync(file, "utf8").replace(/--[^\n]*/gu, " ");
  for (const [, columns] of code.matchAll(/returns\s+table\s*\(([\s\S]*?)\)\s*language/giu)) {
    const days = [...columns.matchAll(/(?:^|,)\s*(\w+)\s+date\s*(?=,|$)/giu)].map((m) => m[1]);
    if (days.length)
      problems.push(`${path.relative(ROOT, file)} returns ${days.join(", ")} as date: return a day as text (::text).`);
  }
}

const migrations = listMigrations();
const reservations = readReservations();
const seen = new Map();
for (const m of migrations) {
  if (seen.has(m.number))
    problems.push(`Two migrations share the number ${m.number}: ${seen.get(m.number)} and ${m.name}.`);
  seen.set(m.number, m.name);
  if (!reservations.has(m.number))
    problems.push(`${m.name}: its number is not in NUMEROS.md; numbers come from npm run db:new.`);
  const forbidden = forbiddenInMigration(m.text);
  if (forbidden)
    problems.push(
      `${m.name} uses "${forbidden}": functions, procedures, triggers and policies go in the repeatable files.`,
    );
}

const git = (args) => {
  try {
    return execFileSync("git", args, { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
  } catch {
    return null;
  }
};
if (git(["rev-parse", "--verify", "--quiet", "origin/main"])) {
  const onMain = new Set(
    (git(["ls-tree", "--name-only", "origin/main", "packages/db/migrations/"]) ?? "").split("\n").filter(Boolean),
  );
  const changed = process.argv.includes("--pre-push")
    ? git(["diff", "--name-status", "origin/main...HEAD", "--", "packages/db/migrations/"])
    : git(["diff", "--cached", "--name-status", "--", "packages/db/migrations/"]);
  for (const line of (changed ?? "").split("\n").filter(Boolean)) {
    const [status, ...files] = line.split("\t");
    const file = files[0];
    if (/^[MDR]/u.test(status) && onMain.has(file) && MIGRATION_RE.test(path.basename(file))) {
      problems.push(`${file} is on main already (it may be applied): write a new migration instead of changing it.`);
    }
  }
}

if (problems.length) {
  console.error(`packages/db check failed:\n${problems.map((p) => `  ${p}`).join("\n")}`);
  process.exitCode = 1;
} else {
  console.log(`packages/db check passed (${migrations.length} migrations).`);
}
