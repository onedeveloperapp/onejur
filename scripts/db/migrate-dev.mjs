#!/usr/bin/env node
/**
 * Applies main's database to the free project (docs/PLANO.md 3.1 and 4.8), never a worktree's own files:
 *
 *   npm run db:migrate:dev              apply what origin/main has
 *   npm run db:migrate:dev -- --plan    say what would be applied, writing nothing
 *
 * It fetches origin, copies packages/db and scripts/db of origin/main into .cache/migrate-dev/<commit>/ and runs that
 * copy's migrator against DATABASE_SESSION_URL from apps/web/.env.local (the session pooler; in the CI's `dev` job,
 * DEV_DATABASE_URL from the environment, its secret), as the environment
 * "desenvolvimento", with the ancestry check on: a database marked as another environment, or an object applied from
 * a commit main does not have, stops it. The CI's `dev` job runs it after every push to main that changes the
 * database or the worker; by hand, it is the same command. It prints no credential: the URL is read by name and never echoed, not even in an error.
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import postgres from "postgres";
import { ROOT } from "./lib.mjs";

const plan = process.argv.includes("--plan");
// A file of the commit may be bigger than execFileSync's 1 MiB by default (the comarcas' seed passed it on 2026-12-16).
const git = (args, encoding = "utf8") =>
  execFileSync("git", args, { cwd: ROOT, encoding, stdio: ["ignore", "pipe", "pipe"], maxBuffer: 1 << 26 });

function readUrl() {
  const fromEnv = process.env.DEV_DATABASE_URL?.trim();
  if (fromEnv) return { value: fromEnv, name: "DEV_DATABASE_URL" };
  const file = path.join(ROOT, "apps", "web", ".env.local");
  if (!fs.existsSync(file))
    throw new Error("apps/web/.env.local is missing: the user types the free project's keys there.");
  const line = fs
    .readFileSync(file, "utf8")
    .split(/\r?\n/u)
    .find((l) => l.trim().startsWith("DATABASE_SESSION_URL="));
  const value = line
    ? line
        .slice(line.indexOf("=") + 1)
        .trim()
        .replace(/^["']|["']$/gu, "")
    : "";
  if (!value) throw new Error("DATABASE_SESSION_URL is empty in apps/web/.env.local.");
  return { value, name: "DATABASE_SESSION_URL" };
}

function sessionUrl() {
  const { value, name } = readUrl();
  let host;
  try {
    host = new URL(value).hostname;
  } catch {
    throw new Error(`${name} does not read as a URL (its value is not shown).`);
  }
  if (!/\.pooler\.supabase\.com$/u.test(host)) throw new Error(`${name} is not a Supabase pooler address.`);
  return { value, host };
}

let sql;
try {
  const { value, host } = sessionUrl();
  git(["fetch", "--quiet", "origin", "main"]);
  const commit = git(["rev-parse", "origin/main"]).trim();
  const copy = path.join(ROOT, ".cache", "migrate-dev", commit);
  if (!fs.existsSync(path.join(copy, ".complete"))) {
    fs.rmSync(copy, { recursive: true, force: true });
    const files = git(["ls-tree", "-r", "--name-only", commit, "--", "packages/db", "scripts/db"])
      .split("\n")
      .filter(Boolean);
    for (const file of files) {
      const target = path.join(copy, ...file.split("/"));
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.writeFileSync(target, git(["show", `${commit}:${file}`], "buffer"));
    }
    fs.writeFileSync(path.join(copy, ".complete"), `${commit}\n`);
  }
  // The copy resolves its packages from this repository's node_modules, two folders up.
  const migratorFile = path.join(copy, "scripts", "db", "migrator.mjs");
  if (plan && !fs.readFileSync(migratorFile, "utf8").includes("dryRun")) {
    throw new Error(
      `main's migrator (${commit.slice(0, 8)}) has no dry run yet: push the migrator that has one first.`,
    );
  }
  const { migrate, MigrationRefused } = await import(pathToFileURL(migratorFile).href);
  sql = postgres(value, {
    max: 1,
    prepare: false,
    ssl: "require",
    connect_timeout: 20,
    onnotice: () => {},
    connection: { application_name: "db-migrate-dev" },
  });
  console.log(`${plan ? "Plan" : "Applying"} origin/main ${commit.slice(0, 8)} on ${host} as "desenvolvimento".`);
  try {
    const result = await migrate(sql, {
      environment: "desenvolvimento",
      checkAncestry: true,
      commit,
      dbDir: path.join(copy, "packages", "db"),
      dryRun: plan,
      log: (line) => console.log(line),
    });
    const verb = plan ? "would apply" : "applied";
    console.log(`${verb}: ${result.migrations.length} migrations, ${result.repeatables.length} repeatable objects.`);
    for (const name of [...result.migrations, ...result.repeatables]) if (plan) console.log(`  ${name}`);
  } catch (error) {
    if (error instanceof MigrationRefused) {
      console.error(`MIGRATION REFUSED\n${error.lines.map((l) => `  ${l}`).join("\n")}`);
      process.exitCode = 1;
    } else throw error;
  }
} catch (error) {
  // A connection error may carry the address: say only the class of the failure.
  const safe = error?.code
    ? `${error.code}${error.migrationLabel ? ` in ${error.migrationLabel}` : ""}`
    : error?.message;
  console.error(`db:migrate:dev stopped: ${String(safe).replace(/postgres(ql)?:\/\/\S+/gu, "[address]")}`);
  process.exitCode = 1;
} finally {
  if (sql) await sql.end({ timeout: 5 });
}
