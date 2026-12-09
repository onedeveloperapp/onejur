// The migrator's refusals and records, each case on a database of its own on the embedded server:
//   npm run test:db -- --no-tests --then "node --test scripts/db/migrator.test.mjs"
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, test } from "node:test";
import postgres from "postgres";
import { MigrationRefused, migrate } from "./migrator.mjs";

const url = process.env.EMBEDDED_DB_URL;
if (!url)
  throw new Error(
    'Run through the embedded runner: npm run test:db -- --no-tests --then "node --test scripts/db/migrator.test.mjs"',
  );
const serverUrl = new URL(url);
const admin = postgres({ ...connectionOf("postgres"), max: 1 });
const opened = [];
let counter = 0;

function connectionOf(database) {
  return {
    host: serverUrl.hostname,
    port: Number(serverUrl.port),
    user: serverUrl.username,
    password: serverUrl.password,
    database,
    prepare: false,
    onnotice: () => {},
  };
}

/** A database and a packages/db folder of its own, written from a map of relative path to text. */
async function fixture(files) {
  counter += 1;
  const name = `mig_${process.pid}_${counter}`;
  await admin.unsafe(`drop database if exists ${name} with (force)`);
  await admin.unsafe(`create database ${name}`);
  const sql = postgres({ ...connectionOf(name), max: 1 });
  opened.push({ sql, name });
  const dbDir = fs.mkdtempSync(path.join(os.tmpdir(), "db-fixture-"));
  const write = (rel, text) => {
    const file = path.join(dbDir, ...rel.split("/"));
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, text);
  };
  for (const [rel, text] of Object.entries(files)) write(rel, text);
  return {
    sql,
    dbDir,
    write,
    remove: (rel) => fs.rmSync(path.join(dbDir, ...rel.split("/"))),
    run: (extra = {}) => migrate(sql, { environment: "testes", commit: null, dbDir, ...extra }),
  };
}

const refusal = async (promise, words) => {
  await assert.rejects(
    promise,
    (error) => error instanceof MigrationRefused && error.lines.some((line) => line.includes(words)),
  );
};

after(async () => {
  for (const { sql, name } of opened) {
    await sql.end({ timeout: 5 });
    await admin.unsafe(`drop database if exists ${name} with (force)`);
  }
  await admin.end({ timeout: 5 });
});

test("applies the numbered migrations, then the repeatable objects, and a second run applies nothing", async () => {
  const f = await fixture({
    "migrations/0001_a.sql": "create schema app; create table app.t (id int primary key);",
    "functions/app/count.sql":
      "create or replace function app.count_t() returns bigint language sql stable as $$ select count(*) from app.t $$;",
    "grants/app.sql": "grant usage on schema app to authenticated;",
  });
  const first = await f.run();
  assert.deepEqual(first.migrations, ["0001_a.sql"]);
  assert.deepEqual(first.repeatables, ["functions/app/count.sql", "grants/app.sql"]);
  const [row] = await f.sql`select checksum from ops.schema_migrations where number = 1`;
  assert.match(row.checksum, /^[0-9a-f]{64}$/);
  const second = await f.run();
  assert.deepEqual([second.migrations, second.repeatables], [[], []]);
});

test("a repeatable object is applied again only when its text changes, and the same text with CRLF is the same", async () => {
  const f = await fixture({
    "migrations/0001_a.sql": "create schema app;",
    "functions/app/one.sql":
      "create or replace function app.one() returns int language sql immutable as $$ select 1 $$;",
  });
  await f.run();
  // A line end added at the end changes the text; the same text written again with CRLF, or with a BOM, does not.
  f.write(
    "functions/app/one.sql",
    "create or replace function app.one() returns int language sql immutable as $$ select 1 $$;" + "\r\n",
  );
  assert.deepEqual((await f.run()).repeatables, ["functions/app/one.sql"]);
  f.write(
    "functions/app/one.sql",
    "\uFEFFcreate or replace function app.one() returns int language sql immutable as $$ select 1 $$;\n",
  );
  assert.deepEqual((await f.run()).repeatables, [], "a BOM and CRLF do not change the hash");
  f.write(
    "functions/app/one.sql",
    "create or replace function app.one() returns int language sql immutable as $$ select 2 $$;\n",
  );
  assert.deepEqual((await f.run()).repeatables, ["functions/app/one.sql"]);
  const [{ one }] = await f.sql`select app.one() as one`;
  assert.equal(one, 2);
});

test("refuses an applied migration whose text changed", async () => {
  const f = await fixture({ "migrations/0001_a.sql": "create schema app;" });
  await f.run();
  f.write("migrations/0001_a.sql", "create schema app; create table app.t (id int);");
  await refusal(f.run(), "changed after it was applied");
});

test("refuses a numbered migration that defines a function, a trigger or a policy", async () => {
  const f = await fixture({
    "migrations/0001_a.sql": "create schema app;\ncreate function app.f() returns int language sql as $$ select 1 $$;",
  });
  await refusal(f.run(), "create function");
  const g = await fixture({
    "migrations/0001_a.sql":
      "create schema app; create table app.t (id int);\ndo $$ begin create policy p on app.t using (true); end $$;",
  });
  await refusal(g.run(), "create policy");
});

test("refuses a pending migration below the highest applied, unless it carries the mark or NUMEROS.md reserved it", async () => {
  const f = await fixture({
    "migrations/0001_a.sql": "create schema app;",
    "migrations/0003_c.sql": "create table app.c (id int);",
  });
  await f.run();
  f.write("migrations/0002_b.sql", "create table app.b (id int);");
  await refusal(f.run(), "numbered below 3");
  f.write("migrations/0002_b.sql", "-- migracao:fora-de-ordem\ncreate table app.b (id int);");
  assert.deepEqual((await f.run()).migrations, ["0002_b.sql"]);
  f.write("migrations/0005_e.sql", "create table app.e (id int);");
  await f.run();
  f.write("migrations/0004_d.sql", "create table app.d (id int);");
  await refusal(f.run(), "numbered below 5");
  f.write(
    "migrations/NUMEROS.md",
    "| Número | Sessão | Assunto | Data |\n|---|---|---|---|\n| 0004 | outra | d | 2026-12-08 |\n",
  );
  assert.deepEqual((await f.run()).migrations, ["0004_d.sql"]);
  f.write("migrations/0003_x.sql", "create table app.x (id int);");
  await refusal(f.run(), "Two migrations share the number 3");
});

test("refuses a repeatable object gone from disk until removidos.txt lists it, then forgets it", async () => {
  const f = await fixture({
    "migrations/0001_a.sql": "create schema app;",
    "functions/app/one.sql":
      "create or replace function app.one() returns int language sql immutable as $$ select 1 $$;",
  });
  await f.run();
  f.remove("functions/app/one.sql");
  await refusal(f.run(), "gone from disk");
  f.write("migrations/0002_drop_one.sql", "drop function app.one();");
  f.write("removidos.txt", "# retired\nfunctions/app/one.sql\n");
  assert.deepEqual((await f.run()).migrations, ["0002_drop_one.sql"]);
  const rows = await f.sql`select path from ops.repeatable_objects`;
  assert.equal(rows.length, 0);
});

test("refuses a database marked as another environment", async () => {
  const f = await fixture({ "migrations/0001_a.sql": "create schema app;" });
  await f.run();
  await refusal(f.run({ environment: "producao" }), 'marked "testes"');
});

test("waits for a busy lock a few times instead of failing at once", async () => {
  const f = await fixture({ "migrations/0001_a.sql": "create schema app; create table app.t (id int);" });
  await f.run();
  f.write("migrations/0002_b.sql", "alter table app.t add column b int;");
  const holder = postgres({ ...connectionOf(opened.at(-1).name), max: 1 });
  let release;
  const held = holder.begin(async (tx) => {
    await tx`lock table app.t in access exclusive mode`;
    await new Promise((resolve) => (release = resolve));
  });
  await new Promise((resolve) => setTimeout(resolve, 200));
  const lines = [];
  const running = f.run({ log: (line) => lines.push(line) });
  setTimeout(() => release(), 4500);
  const result = await running;
  await held;
  await holder.end({ timeout: 5 });
  assert.deepEqual(result.migrations, ["0002_b.sql"]);
  assert.ok(
    lines.some((line) => line.includes("trying again")),
    "it said it tried again",
  );
});

test("a dry run says what would be applied and writes nothing, not even the migrator's own tables", async () => {
  const f = await fixture({
    "migrations/0001_a.sql": "create schema app;",
    "grants/app.sql": "grant usage on schema app to authenticated;",
  });
  const plan = await f.run({ dryRun: true });
  assert.deepEqual([plan.migrations, plan.repeatables], [["0001_a.sql"], ["grants/app.sql"]]);
  const [{ exists }] = await f.sql`select to_regclass('ops.schema_migrations') is not null as exists`;
  assert.equal(exists, false, "the dry run created nothing");
  await f.run();
  f.write("migrations/0002_b.sql", "create table app.b (id int);");
  assert.deepEqual((await f.run({ dryRun: true })).migrations, ["0002_b.sql"]);
  const [{ count }] = await f.sql`select count(*)::int as count from ops.schema_migrations`;
  assert.equal(count, 1, "the dry run applied nothing");
  await refusal(f.run({ dryRun: true, environment: "producao" }), 'marked "testes"');
});

test("a function written again applies every grant again, since a drop inside it takes its grants", async () => {
  const f = await fixture({
    "migrations/0001_a.sql": "create schema app;",
    "functions/app/one.sql":
      "create or replace function app.one() returns int language sql immutable as $$ select 1 $$;",
    "grants/app/one.sql": "grant execute on function app.one() to authenticated;",
    "grants/app/schema.sql": "grant usage on schema app to authenticated;",
  });
  await f.run();
  f.write(
    "functions/app/one.sql",
    "drop function if exists app.one();\ncreate function app.one() returns bigint language sql immutable as $$ select 1::bigint $$;",
  );
  const second = await f.run();
  assert.deepEqual(second.repeatables, ["functions/app/one.sql", "grants/app/one.sql", "grants/app/schema.sql"]);
  const [{ ok }] = await f.sql`select has_function_privilege('authenticated', 'app.one()', 'execute') as ok`;
  assert.equal(ok, true, "the grant is back");
});

test("a migration that recreates a table gets every trigger, policy and grant back, though none of their texts changed", async () => {
  const f = await fixture({
    "migrations/0001_a.sql":
      "create schema app; create table app.t (id int, at timestamptz not null default now()); grant usage on schema app to authenticated;",
    "functions/app/refuse.sql":
      "create or replace function app.refuse() returns trigger language plpgsql as $$ begin raise exception 'no'; end $$;",
    "triggers/app/t.sql":
      "drop trigger if exists t_refuse on app.t;\ncreate trigger t_refuse before delete on app.t for each row execute function app.refuse();",
    "policies/app/t.sql":
      "alter table app.t enable row level security;\ndrop policy if exists t_all on app.t;\ncreate policy t_all on app.t to authenticated using (true);",
    "grants/app/t.sql": "grant select on app.t to authenticated;",
  });
  await f.run();
  // The table becomes partitioned by month: the old one, and everything attached to it, is dropped.
  f.write(
    "migrations/0002_b.sql",
    "drop table app.t;\ncreate table app.t (id int, at timestamptz not null default now()) partition by range (at);\n" +
      "create table app.t_2026_12 partition of app.t for values from ('2026-12-01') to ('2027-01-01');",
  );
  const second = await f.run();
  assert.deepEqual(second.repeatables, ["triggers/app/t.sql", "policies/app/t.sql", "grants/app/t.sql"]);
  const [state] = await f.sql`
    select (select relrowsecurity from pg_class where oid = 'app.t'::regclass) as rls,
           (select count(*)::int from pg_policy where polrelid = 'app.t'::regclass) as policies,
           (select count(*)::int from pg_trigger where tgrelid = 'app.t'::regclass and not tgisinternal) as triggers,
           has_table_privilege('authenticated', 'app.t', 'select') as granted`;
  assert.deepEqual(state, { rls: true, policies: 1, triggers: 1, granted: true });
  assert.deepEqual((await f.run()).repeatables, [], "and a run with nothing pending applies nothing");
});
