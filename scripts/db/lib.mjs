// What the migrator, the embedded runner, the allocator and the harness check share (docs/PLANO.md 4.8 and 11).
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
export const DB_DIR = path.join(ROOT, "packages", "db");
export const MIGRATIONS_DIR = path.join(DB_DIR, "migrations");
export const NUMBERS_FILE = path.join(MIGRATIONS_DIR, "NUMEROS.md");
export const RETIRED_FILE = path.join(DB_DIR, "removidos.txt");

/** The schemas that hold tables (docs/PLANO.md 4.2); the function schemas (api, admin, worker, private, live) hold none. */
export const TABLE_SCHEMAS = [
  "core",
  "billing",
  "custody",
  "cases",
  "docs",
  "lawsuits",
  "filing",
  "msg",
  "work",
  "fin",
  "mkt",
  "site",
  "pub",
  "ai",
  "ref",
  "ops",
  "pax",
  "analytics",
  "test",
];
/** Tables whose firm is not an org_id column. */
export const FIRM_KEYS = { "core.firms": "id" };

/**
 * The repeatable kinds, in the order they are applied: a trigger needs its function, a policy its helpers, and the
 * seeds (idempotent upserts of the platform's data, such as the kinds of work) come last.
 */
export const KINDS = ["functions", "triggers", "policies", "grants", "seeds"];
export const MIGRATION_RE = /^(\d{4})_([a-z0-9_]+)\.sql$/u;
/** A numbered migration may sit below the highest applied number only when it says so (docs/PLANO.md 4.8). */
export const OUT_OF_ORDER_MARK = "-- migracao:fora-de-ordem";

/** The text a checksum is taken over: no BOM (the PowerShell of this machine writes one) and LF line ends. */
export function normalize(text) {
  return text.replace(/^\uFEFF/u, "").replace(/\r\n/gu, "\n");
}

export const sha256 = (text) => createHash("sha256").update(text, "utf8").digest("hex");

/** A path relative to packages/db, with forward slashes, as it is recorded in ops.repeatable_objects. */
export const relOfDb = (file, dbDir = DB_DIR) => path.relative(dbDir, file).split(path.sep).join("/");

export function listMigrations(dir = MIGRATIONS_DIR) {
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((name) => MIGRATION_RE.test(name))
    .sort()
    .map((name) => {
      const file = path.join(dir, name);
      const text = normalize(fs.readFileSync(file, "utf8"));
      const [, number, subject] = MIGRATION_RE.exec(name);
      return { number: Number(number), name, subject, file, text, checksum: sha256(text) };
    });
}

function walk(dir) {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return walk(full);
    return entry.isFile() && entry.name.endsWith(".sql") ? [full] : [];
  });
}

/** Every repeatable object file, in the order of KINDS and then of its path. */
export function listRepeatables(dbDir = DB_DIR) {
  return KINDS.flatMap((kind) =>
    walk(path.join(dbDir, kind))
      .map((file) => {
        const text = normalize(fs.readFileSync(file, "utf8"));
        return { kind, path: relOfDb(file, dbDir), file, text, hash: sha256(text) };
      })
      .sort((a, b) => a.path.localeCompare(b.path)),
  );
}

/** Repeatable paths retired on purpose: the numbered migration that dropped the object comes first. */
export function readRetired(file = RETIRED_FILE) {
  if (!fs.existsSync(file)) return new Set();
  return new Set(
    normalize(fs.readFileSync(file, "utf8"))
      .split("\n")
      .map((line) => line.trim())
      .filter((line) => line && !line.startsWith("#")),
  );
}

/** SQL without its comments, so a word in a comment never trips a check. Quoted text stays. */
export function withoutComments(sql) {
  return sql.replace(/\/\*[\s\S]*?\*\//gu, " ").replace(/--[^\n]*/gu, " ");
}

/**
 * What a numbered migration may not do: define a function, a procedure, a trigger or a policy, which live in the
 * files that are applied again when they change. Returns the offending words, or null.
 */
export function forbiddenInMigration(sql) {
  const match =
    /\b(create\s+(?:or\s+replace\s+)?(?:function|procedure|trigger|constraint\s+trigger|event\s+trigger)|(?:create|alter)\s+policy)\b/iu.exec(
      withoutComments(sql),
    );
  return match ? match[1].replace(/\s+/gu, " ").toLowerCase() : null;
}

/** The numbers the allocator gave, from the NUMEROS.md table: number -> {session, subject, date}. */
export function readReservations(file = NUMBERS_FILE) {
  const map = new Map();
  if (!fs.existsSync(file)) return map;
  for (const line of normalize(fs.readFileSync(file, "utf8")).split("\n")) {
    const cells = line.split("|").map((cell) => cell.trim());
    if (cells.length >= 5 && /^\d{4}$/u.test(cells[1])) {
      map.set(Number(cells[1]), { session: cells[2], subject: cells[3], date: cells[4] });
    }
  }
  return map;
}

function git(args, cwd = ROOT) {
  try {
    return execFileSync("git", args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
  } catch {
    return null;
  }
}

export const gitHead = (cwd = ROOT) => git(["rev-parse", "HEAD"], cwd);
export const gitCommonDir = (cwd = ROOT) => {
  const dir = git(["rev-parse", "--git-common-dir"], cwd);
  return dir ? path.resolve(cwd, dir) : null;
};
/** The last commit that touched a file, or null when it was never committed. */
export const gitLastCommitOf = (file, cwd = ROOT) => git(["log", "-1", "--format=%H", "--", file], cwd) || null;
/** Whether `ancestor` is an ancestor of `of` (the same commit counts). */
export function gitIsAncestor(ancestor, of = "HEAD", cwd = ROOT) {
  try {
    execFileSync("git", ["merge-base", "--is-ancestor", ancestor, of], { cwd, stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
}
/** Whether the working tree has no change of its own (the dev migration runs only from a clean copy of main). */
export const gitIsClean = (cwd = ROOT) => git(["status", "--porcelain"], cwd) === "";
