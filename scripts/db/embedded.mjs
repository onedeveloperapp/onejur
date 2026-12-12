#!/usr/bin/env node
/**
 * The database tests on an embedded PostgreSQL 17, with no Docker (docs/PLANO.md 3.1 and 4.8).
 *
 *   npm run test:db                         migrate a template (once per schema hash) and run every pgTAP file
 *   npm run test:db -- --only ops/          the files whose path contains "ops/"
 *   npm run test:db -- --workers 4          how many copies of the template run files at once (2 by default)
 *   npm run test:db -- --no-tests           only build (or reuse) the template
 *   npm run test:db -- --fresh              build the template again even if its hash is known
 *   npm run test:db -- --sql file.sql       run a SQL file on a fresh copy and print its rows
 *   npm run test:db -- --then "command"     run a command with EMBEDDED_DB_URL on a fresh copy
 *   npm run test:db -- --keep               leave the server running when done
 *
 * Each worktree has its own data folder (.cache/db-embedded) and its own port, from TEST_PG_PORT or derived
 * from the worktree's path in 54400 to 54499, so two sessions never share a server. The first run downloads
 * pgTAP from PGXN into the embedded server's folder of extensions. A test file runs inside a transaction that
 * is rolled back, on its own copy of the template.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import EmbeddedPostgres from "embedded-postgres";
import postgres from "postgres";
import { DB_DIR, ROOT, listMigrations, listRepeatables, normalize, sha256 } from "./lib.mjs";
import { MigrationRefused, migrate } from "./migrator.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const flag = (name) => args.includes(name);
const value = (name, fallback) => (args.includes(name) ? args[args.indexOf(name) + 1] : fallback);

const PGTAP_VERSION = "1.3.3";
const cache = path.join(ROOT, ".cache", "db-embedded");
const dataDir = path.join(cache, "data");
const port = Number(
  process.env.TEST_PG_PORT || 54400 + (parseInt(sha256(fs.realpathSync(ROOT).toLowerCase()).slice(0, 8), 16) % 100),
);
const workers = Math.max(1, Number(value("--workers", Math.min(4, Math.max(2, Math.floor(os.cpus().length / 4))))));
const only = value("--only", null);
const testsDir = path.join(DB_DIR, "tests");
const shimFile = path.join(here, "supabase-shim.sql");
const verbose = flag("--verbose");
const log = (line) => console.log(line);

// ---------- pgTAP, once ----------

function nativeDir() {
  const packageName = {
    win32: "@embedded-postgres/windows-x64",
    darwin: process.arch === "arm64" ? "@embedded-postgres/darwin-arm64" : "@embedded-postgres/darwin-x64",
    linux: process.arch === "arm64" ? "@embedded-postgres/linux-arm64" : "@embedded-postgres/linux-x64",
  }[process.platform];
  if (!packageName) throw new Error(`Unsupported platform ${process.platform}`);
  // The platform package exports no package.json, so it is found on disk, where the root install puts it.
  const dir = path.join(ROOT, "node_modules", ...packageName.split("/"), "native");
  if (!fs.existsSync(dir)) throw new Error(`Embedded PostgreSQL binaries not found at ${dir}`);
  return dir;
}

/** The folder that holds plpgsql.control: `share/extension` on Windows, `share/postgresql/extension` on Linux. */
function extensionDir() {
  const native = nativeDir();
  for (const candidate of [
    path.join(native, "share", "extension"),
    path.join(native, "share", "postgresql", "extension"),
  ]) {
    if (fs.existsSync(path.join(candidate, "plpgsql.control"))) return candidate;
  }
  throw new Error(`No folder of extensions under ${native}`);
}

async function ensurePgTap() {
  const dir = extensionDir();
  if (fs.existsSync(path.join(dir, "pgtap.control"))) return;
  log(`Downloading pgTAP ${PGTAP_VERSION} from PGXN (first run only)...`);
  const response = await fetch(`https://api.pgxn.org/dist/pgtap/${PGTAP_VERSION}/pgtap-${PGTAP_VERSION}.zip`);
  if (!response.ok) throw new Error(`pgTAP download failed: HTTP ${response.status}`);
  const { unzipSync, strFromU8 } = await import("fflate");
  const files = unzipSync(new Uint8Array(await response.arrayBuffer()));
  const source = files[`pgtap-${PGTAP_VERSION}/sql/pgtap.sql.in`];
  const control = files[`pgtap-${PGTAP_VERSION}/pgtap.control`];
  if (!source || !control) throw new Error("pgTAP archive does not have the expected layout");
  const sql = strFromU8(source)
    .split("__OS__")
    .join(process.platform)
    .split("__VERSION__")
    .join(PGTAP_VERSION.split(".").slice(0, 2).join("."));
  fs.writeFileSync(path.join(dir, `pgtap--${PGTAP_VERSION}.sql`), sql);
  fs.writeFileSync(path.join(dir, "pgtap.control"), strFromU8(control));
}

// ---------- the server ----------

const connect = (database, max = 1) =>
  postgres({
    host: "127.0.0.1",
    port,
    user: "postgres",
    password: "postgres",
    database,
    max,
    prepare: false,
    onnotice: () => {},
    connect_timeout: 20,
  });

function describeError(error, source) {
  const lines = [error.message];
  if (error.migrationLabel) lines.unshift(`in ${error.migrationLabel}`);
  if (error.detail) lines.push(`  detail: ${error.detail}`);
  if (error.hint) lines.push(`  hint: ${error.hint}`);
  if (error.where) lines.push(`  where: ${String(error.where).split("\n").slice(0, 4).join(" | ")}`);
  const position = Number(error.position);
  if (source && position > 0) {
    const line = source.slice(0, position).split("\n").length;
    lines.push(`  at line ${line}: ${source.split("\n")[line - 1]?.trim().slice(0, 200)}`);
  }
  return lines.join("\n");
}

/** The test fixtures: tests/_*.sql, applied to the template after the migrations (the two firms, sign in). */
function fixtureFiles() {
  if (!fs.existsSync(testsDir)) return [];
  return fs
    .readdirSync(testsDir)
    .filter((name) => name.startsWith("_") && name.endsWith(".sql"))
    .sort()
    .map((name) => ({ name, text: normalize(fs.readFileSync(path.join(testsDir, name), "utf8")) }));
}

/** The hash a template is kept by: the stand-in, every migration, repeatable object and fixture, and pgTAP. */
function schemaHash() {
  const parts = [`pgtap ${PGTAP_VERSION}`, normalize(fs.readFileSync(shimFile, "utf8"))];
  for (const file of listMigrations()) parts.push(`${file.name}\n${file.checksum}`);
  for (const object of listRepeatables()) parts.push(`${object.path}\n${object.hash}`);
  for (const fixture of fixtureFiles()) parts.push(`tests/${fixture.name}\n${sha256(fixture.text)}`);
  return sha256(parts.join("\n\u0000\n")).slice(0, 12);
}

async function ensureRoles(admin) {
  await admin.unsafe(`
    do $$
    begin
      if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin noinherit; end if;
      if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin noinherit; end if;
      if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role nologin noinherit bypassrls; end if;
      if not exists (select 1 from pg_roles where rolname = 'authenticator') then create role authenticator login noinherit password 'postgres'; end if;
    end
    $$;
    grant anon, authenticated, service_role to authenticator;
  `);
}

async function buildTemplate(admin, name) {
  const started = Date.now();
  await admin.unsafe(`create database ${name}`);
  const db = connect(name);
  try {
    await db.unsafe("revoke create on schema public from public");
    await db.unsafe(normalize(fs.readFileSync(shimFile, "utf8")));
    await db.unsafe("create extension if not exists pgtap with schema extensions");
    const result = await migrate(db, { environment: "testes", log: verbose ? log : () => {}, commit: null });
    for (const fixture of fixtureFiles()) await db.unsafe(fixture.text);
    log(
      `Template ${name}: ${result.migrations.length} migrations and ${result.repeatables.length} repeatable objects in ${((Date.now() - started) / 1000).toFixed(1)} s.`,
    );
  } finally {
    await db.end({ timeout: 5 });
  }
}

async function copyOf(admin, template, name) {
  await admin.unsafe(`drop database if exists ${name} with (force)`);
  await admin.unsafe(`create database ${name} template ${template}`);
}

// ---------- pgTAP ----------

function testFiles() {
  const out = [];
  const walk = (dir) => {
    if (!fs.existsSync(dir)) return;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.name.endsWith(".sql") && !entry.name.startsWith("_")) out.push(full);
    }
  };
  walk(testsDir);
  return out
    .map((file) => ({ file, rel: path.relative(testsDir, file).split(path.sep).join("/") }))
    .filter((t) => !only || t.rel.includes(only))
    .sort((a, b) => a.rel.localeCompare(b.rel));
}

const ROLLBACK = Symbol("rollback");

async function runFile(db, test) {
  const source = normalize(fs.readFileSync(test.file, "utf8"));
  if (/^\s*(begin|commit|rollback)\s*;/imu.test(source)) {
    return {
      ok: false,
      lines: [
        `${test.rel}: the runner opens and rolls back the transaction; take begin, commit and rollback out of the file.`,
      ],
    };
  }
  let results;
  try {
    await db.begin(async (tx) => {
      await tx.unsafe("set local search_path = extensions, tests, public");
      await tx.unsafe("set local timezone = 'America/Sao_Paulo'");
      await tx.unsafe("set local statement_timeout = '120s'");
      results = await tx.unsafe(source);
      throw ROLLBACK;
    });
  } catch (error) {
    if (error !== ROLLBACK) return { ok: false, lines: [`TEST ERROR ${test.rel}`, describeError(error, source)] };
  }
  const sets = Array.isArray(results?.[0]) || results?.length === 0 ? results : [results];
  const lines = (sets ?? [])
    .flatMap((set) => (Array.isArray(set) ? set : [set]))
    .flatMap((row) => (row && typeof row === "object" ? Object.values(row).filter((v) => typeof v === "string") : []))
    .flatMap((chunk) => chunk.split("\n"));
  const plan = lines.map((line) => /^1\.\.(\d+)$/u.exec(line)).find(Boolean);
  const assertions = lines.filter((line) => /^(?:not )?ok\s+\d+/u.test(line));
  const failed = assertions.filter((line) => line.startsWith("not ok"));
  const planned = plan ? Number(plan[1]) : -1;
  if (!plan || assertions.length !== planned || failed.length) {
    return {
      ok: false,
      lines: [
        `FAILED ${test.rel}: ${assertions.length}/${planned} assertions, ${failed.length} failing`,
        ...lines
          .filter((l) => l.startsWith("not ok") || l.startsWith("#"))
          .slice(0, 60)
          .map((l) => `  ${l}`),
      ],
    };
  }
  return { ok: true, count: assertions.length, lines: [`pgTAP ${test.rel}: ${assertions.length}/${planned}`] };
}

// ---------- run ----------

await ensurePgTap();
fs.mkdirSync(cache, { recursive: true });
const server = new EmbeddedPostgres({
  databaseDir: dataDir,
  user: "postgres",
  password: "postgres",
  port,
  persistent: true,
  initdbFlags: ["--encoding=UTF8", "--locale-provider=builtin", "--builtin-locale=C.UTF-8", "--locale=C"],
  // A server for tests only, which nothing keeps: no JIT, and no wait for the disk at each commit or checkpoint.
  postgresFlags: ["-c", "jit=off", "-c", "fsync=off", "-c", "synchronous_commit=off", "-c", "full_page_writes=off"],
  onLog: () => {},
  onError: (message) => {
    if (verbose) console.error(String(message));
  },
});

let exitCode = 0;
if (!fs.existsSync(path.join(dataDir, "PG_VERSION"))) await server.initialise();
await server.start();
const admin = connect("postgres");
// The server says it is ready a moment before it takes a connection on a loaded machine (CI, 2026-12-11).
for (let left = 40; ; left -= 1) {
  try {
    await admin`select 1`;
    break;
  } catch (error) {
    if (left === 0 || !["ECONNREFUSED", "ECONNRESET", "57P03"].includes(error.code)) throw error;
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
}
try {
  await ensureRoles(admin);
  const template = `tpl_${schemaHash()}`;
  const known = (await admin`select datname from pg_database where left(datname, 4) = 'tpl_'`).map((r) => r.datname);
  if (flag("--fresh") || !known.includes(template)) {
    if (known.includes(template)) await admin.unsafe(`drop database ${template} with (force)`);
    // Built under another name and renamed once whole, so a run stopped halfway never leaves a half template to reuse.
    const building = `building_${template}`;
    await admin.unsafe(`drop database if exists ${building} with (force)`);
    try {
      await buildTemplate(admin, building);
      await admin.unsafe(`alter database ${building} rename to ${template}`);
    } catch (error) {
      await admin.unsafe(`drop database if exists ${building} with (force)`);
      throw error;
    }
  } else {
    log(`Template ${template} reused (the schema did not change).`);
  }
  for (const stale of known.filter((name) => name !== template))
    await admin.unsafe(`drop database if exists ${stale} with (force)`);

  if (value("--sql", null)) {
    const file = path.resolve(value("--sql"));
    const source = normalize(fs.readFileSync(file, "utf8"));
    await copyOf(admin, template, "run_sql");
    const db = connect("run_sql");
    try {
      const results = await db.unsafe(source);
      const sets = Array.isArray(results[0]) ? results : [results];
      for (const set of sets) if (set.length) console.log(JSON.stringify(set, null, 1));
    } catch (error) {
      console.error(`SQL FILE FAILED\n${describeError(error, source)}`);
      exitCode = 1;
    } finally {
      await db.end({ timeout: 5 });
    }
  }

  if (!flag("--no-tests") && !value("--sql", null)) {
    const tests = testFiles();
    const count = Math.min(workers, Math.max(1, tests.length));
    const started = Date.now();
    for (let i = 1; i <= count; i += 1) await copyOf(admin, template, `test_${i}`);
    const copiedIn = Date.now() - started;
    const queue = [...tests];
    const results = [];
    await Promise.all(
      Array.from({ length: count }, async (_, i) => {
        const db = connect(`test_${i + 1}`);
        try {
          for (let test = queue.shift(); test; test = queue.shift()) {
            const result = await runFile(db, test);
            results.push(result);
            for (const line of result.lines) (result.ok ? console.log : console.error)(line);
          }
        } finally {
          await db.end({ timeout: 5 });
        }
      }),
    );
    const failing = results.filter((r) => !r.ok).length;
    const total = results.reduce((sum, r) => sum + (r.count ?? 0), 0);
    log(
      `pgTAP: ${total} assertions in ${results.length} files, ${failing} failing (${count} copies made in ${copiedIn} ms, ${((Date.now() - started) / 1000).toFixed(1)} s in all).`,
    );
    if (failing) exitCode = 1;
  }

  if (value("--then", null)) {
    await copyOf(admin, template, "then_db");
    // Spawned and awaited, never execSync: this process must keep reading the server's log while the command runs.
    // Blocked in execSync, it read nothing, the pipe filled (64 KB on Linux) with the errors the tests provoke, and
    // every backend that then wrote to the log stopped there, on CPU and waiting on nothing (CI, 2026-12-12).
    const { spawn } = await import("node:child_process");
    const code = await new Promise((resolve) => {
      const child = spawn(value("--then"), {
        cwd: ROOT,
        stdio: "inherit",
        shell: true,
        env: { ...process.env, EMBEDDED_DB_URL: `postgres://postgres:postgres@127.0.0.1:${port}/then_db` },
      });
      child.on("error", () => resolve(1));
      child.on("close", (status) => resolve(status ?? 1));
    });
    if (code !== 0) {
      console.error(`COMMAND FAILED ${value("--then")}`);
      exitCode = 1;
    }
  }
} catch (error) {
  if (error instanceof MigrationRefused)
    console.error(`MIGRATION REFUSED\n${error.lines.map((l) => `  ${l}`).join("\n")}`);
  else console.error(`HARNESS ERROR ${describeError(error)}`);
  exitCode = 1;
} finally {
  await admin.end({ timeout: 5 });
  if (!flag("--keep")) await server.stop();
  else log(`The server stays up on port ${port}.`);
}
// Set, never exit: embedded-postgres stops its server in an exit hook that process.exit would skip.
process.exitCode = exitCode;
