// Applies packages/db to a database: the numbered migrations in order, then every repeatable object whose text
// changed (docs/PLANO.md 4.8). Used by the embedded runner (tests) and by db:migrate:dev (the free project).
//
// What it refuses, before it changes anything:
// - a database of another environment than the caller says (ops.environment);
// - an applied migration whose file is gone or whose text changed (a change is a new migration);
// - a numbered migration that defines a function, procedure, trigger or policy (those are repeatable files);
// - a pending migration numbered below the highest applied, unless NUMEROS.md shows the allocator gave it and it
//   is not applied yet, or the file carries the out-of-order mark;
// - a repeatable object recorded but gone from disk and not listed in removidos.txt;
// - with checkAncestry (a shared database): a repeatable object whose recorded commit is not an ancestor of HEAD,
//   so a copy behind main never puts an old body back over a new one.
import path from "node:path";
import {
  DB_DIR,
  KINDS,
  OUT_OF_ORDER_MARK,
  forbiddenInMigration,
  gitHead,
  gitIsAncestor,
  gitLastCommitOf,
  listMigrations,
  listRepeatables,
  readReservations,
  readRetired,
} from "./lib.mjs";

const LOCK_TIMEOUT = "3s";
const ATTEMPTS = 6; // the first try and up to five more, when a lock is not had in time

export const ENVIRONMENTS = ["testes", "desenvolvimento", "homologacao", "producao"];

export class MigrationRefused extends Error {
  constructor(lines) {
    super(lines.join("\n"));
    this.name = "MigrationRefused";
    this.lines = lines;
  }
}

async function bootstrap(sql, environment) {
  await sql.unsafe(`
    create schema if not exists ops;
    create table if not exists ops.environment (
      only_row boolean primary key default true check (only_row),
      name text not null check (name in ('testes', 'desenvolvimento', 'homologacao', 'producao')),
      set_at timestamptz not null default now()
    );
    create table if not exists ops.schema_migrations (
      number int primary key,
      name text not null,
      checksum text not null,
      commit text,
      applied_at timestamptz not null default now()
    );
    create table if not exists ops.repeatable_objects (
      path text primary key,
      kind text not null,
      hash text not null,
      commit text,
      applied_at timestamptz not null default now()
    );
    revoke all on ops.environment, ops.schema_migrations, ops.repeatable_objects from public;
    alter table ops.environment enable row level security;
    alter table ops.schema_migrations enable row level security;
    alter table ops.repeatable_objects enable row level security;
  `);
  const [row] = await sql`select name from ops.environment`;
  if (!row) {
    await sql`insert into ops.environment (name) values (${environment})`;
    return environment;
  }
  return row.name;
}

/** The environment a database says it is, or null when the migrator never ran there. Reads only. */
async function readEnvironment(sql) {
  const [{ exists }] = await sql`select to_regclass('ops.environment') is not null as exists`;
  if (!exists) return null;
  const [row] = await sql`select name from ops.environment`;
  return row?.name ?? null;
}

/** One transaction, with the lock wait bounded and a few more tries when the lock was not had in time. */
async function inTransaction(sql, work, { log, label }) {
  for (let attempt = 1; ; attempt += 1) {
    try {
      return await sql.begin(async (tx) => {
        await tx.unsafe(`set local lock_timeout = '${LOCK_TIMEOUT}'`);
        return work(tx);
      });
    } catch (error) {
      if (error?.code === "55P03" && attempt < ATTEMPTS) {
        log(`  ${label}: a lock was busy, trying again (${attempt + 1}/${ATTEMPTS})`);
        await new Promise((resolve) => setTimeout(resolve, 500 * attempt));
        continue;
      }
      error.migrationLabel = label;
      throw error;
    }
  }
}

/**
 * @param {import("postgres").Sql} sql a connection with the rights to change the schema (one connection, max 1)
 * @param {{ environment: string, checkAncestry?: boolean, log?: (line: string) => void, commit?: string | null, dbDir?: string, dryRun?: boolean }} options
 *   dryRun: every check, and what would be applied, writing nothing (not even the migrator's own tables).
 */
export async function migrate(sql, options) {
  const { environment, checkAncestry = false, log = () => {}, dbDir = DB_DIR, dryRun = false } = options;
  if (!ENVIRONMENTS.includes(environment)) throw new Error(`Unknown environment ${environment}`);
  const head = options.commit === undefined ? gitHead() : options.commit;

  const stored = dryRun ? await readEnvironment(sql) : await bootstrap(sql, environment);
  if (stored !== null && stored !== environment) {
    throw new MigrationRefused([`This database is marked "${stored}", and the caller asked for "${environment}".`]);
  }

  const files = listMigrations(path.join(dbDir, "migrations"));
  const repeatables = listRepeatables(dbDir);
  const reservations = readReservations(path.join(dbDir, "migrations", "NUMEROS.md"));
  const retired = readRetired(path.join(dbDir, "removidos.txt"));
  const fresh = stored === null;
  const applied = new Map(
    fresh ? [] : (await sql`select number, name, checksum from ops.schema_migrations`).map((r) => [r.number, r]),
  );
  const recorded = new Map(
    fresh ? [] : (await sql`select path, hash, commit from ops.repeatable_objects`).map((r) => [r.path, r]),
  );

  const problems = [];
  const byNumber = new Map();
  for (const file of files) {
    if (byNumber.has(file.number))
      problems.push(
        `Two migrations share the number ${file.number}: ${byNumber.get(file.number).name} and ${file.name}.`,
      );
    byNumber.set(file.number, file);
    const forbidden = forbiddenInMigration(file.text);
    if (forbidden)
      problems.push(
        `${file.name} uses "${forbidden}": functions, procedures, triggers and policies go in packages/db/{${KINDS.join(",")}}.`,
      );
  }
  for (const [number, row] of applied) {
    const file = byNumber.get(number);
    if (!file) problems.push(`Migration ${row.name} is applied but its file is gone.`);
    else if (file.checksum !== row.checksum)
      problems.push(`${file.name} changed after it was applied: write a new migration instead.`);
  }
  const highest = Math.max(0, ...applied.keys());
  const pending = files.filter((file) => !applied.has(file.number));
  for (const file of pending) {
    if (file.number < highest && !reservations.has(file.number) && !file.text.includes(OUT_OF_ORDER_MARK)) {
      problems.push(
        `${file.name} is numbered below ${highest}, the highest applied, and NUMEROS.md does not show it reserved.`,
      );
    }
  }
  const onDisk = new Set(repeatables.map((r) => r.path));
  for (const [file] of recorded) {
    if (!onDisk.has(file) && !retired.has(file)) {
      problems.push(
        `${file} is applied but gone from disk: drop the object in a numbered migration and list the path in packages/db/removidos.txt.`,
      );
    }
  }
  const changed = repeatables.filter((r) => recorded.get(r.path)?.hash !== r.hash);
  // What a repeatable file attaches to a table goes with the table: a function written again may have been dropped
  // first (a new return type), which takes its grants with it, and a migration may recreate a table (one partitioned
  // by month, say), which takes its triggers, policies and grants. So when any function changes, every grant is
  // applied again, and when any migration is applied, every trigger, policy and grant (all idempotent), in their usual
  // order after the functions.
  const again = new Set(pending.length ? ["triggers", "policies", "grants"] : []);
  if (changed.some((r) => r.kind === "functions")) again.add("grants");
  if (again.size) {
    const inChanged = new Set(changed.map((r) => r.path));
    for (const r of repeatables) if (again.has(r.kind) && !inChanged.has(r.path)) changed.push(r);
    const order = new Map(KINDS.map((k, i) => [k, i]));
    changed.sort((x, y) => order.get(x.kind) - order.get(y.kind) || x.path.localeCompare(y.path));
  }
  if (checkAncestry) {
    for (const object of changed) {
      const before = recorded.get(object.path);
      if (before?.commit && !gitIsAncestor(before.commit, head ?? "HEAD")) {
        problems.push(
          `${object.path} was applied from ${before.commit.slice(0, 8)}, which this copy does not have: rebase on main first.`,
        );
      }
    }
  }
  if (problems.length) throw new MigrationRefused(problems);
  if (dryRun) {
    return {
      migrations: pending.map((f) => f.name),
      repeatables: changed.map((r) => r.path),
      environment: stored ?? environment,
      dryRun: true,
    };
  }

  for (const file of pending) {
    await inTransaction(
      sql,
      async (tx) => {
        await tx.unsafe(file.text);
        await tx`insert into ops.schema_migrations (number, name, checksum, commit) values (${file.number}, ${file.name}, ${file.checksum}, ${head})`;
      },
      { log, label: file.name },
    );
    log(`  applied ${file.name}`);
  }

  for (const object of changed) {
    const commit = gitLastCommitOf(object.file) ?? head;
    await inTransaction(
      sql,
      async (tx) => {
        // A function body may name a table another file creates later in this run: the bodies are checked when
        // they run, by the tests.
        await tx.unsafe("set local check_function_bodies = off");
        await tx.unsafe(object.text);
        await tx`
          insert into ops.repeatable_objects (path, kind, hash, commit) values (${object.path}, ${object.kind}, ${object.hash}, ${commit})
          on conflict (path) do update set kind = excluded.kind, hash = excluded.hash, commit = excluded.commit, applied_at = now()`;
      },
      { log, label: object.path },
    );
    log(`  applied ${object.path}`);
  }

  const gone = [...recorded.keys()].filter((file) => !onDisk.has(file) && retired.has(file));
  if (gone.length) await sql`delete from ops.repeatable_objects where path = any(${gone})`;

  return { migrations: pending.map((f) => f.name), repeatables: changed.map((r) => r.path), environment: stored };
}
