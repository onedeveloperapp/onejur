// The copies' handlers against the embedded database (docs/PLANO.md 4.8; parity OP-033, OP-034, PL-018, PL-019), each
// called as the runtime calls it, in the worker's role, with programs that stand in for pg_dump, age and pg_restore and
// a bucket in memory in place of the one outside the vendor: the dump encrypted before it is kept, measured and
// recorded, and a failure that will not be tried again alerted; the firms' files copied encrypted and a copy removed
// once its file left; an erasure appended to the log outside; and the drill, restoring into this very database (a
// cluster that stands in for its own), replaying the erasure before any read, checking the tables and two firms apart.
import { mkdtemp, readdir, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { PassThrough, type Readable } from "node:stream";
import { createHash, randomUUID } from "node:crypto";
import { FakeObjectStore } from "@onejur/storage";
import postgres, { type Sql } from "postgres";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { JobContext, JobRow } from "../../../infra/worker/types.ts";
import { copiasHandlers } from "./copias.ts";
import { collect, ERASURES_PREFIX, type CopiasEnv } from "./env.ts";
import { textOf } from "./erasures.ts";
import type { Program, Programs } from "./programs.ts";

const url = process.env.EMBEDDED_DB_URL;
const asWorker = { connection: { options: "-c role=app_worker" } } as const;

const RECIPIENTS = [`age1${"q".repeat(58)}`, `age1${"p".repeat(58)}`];
const IDENTITY = `AGE-SECRET-KEY-1${"Q".repeat(58)}`;
const DUMP = new TextEncoder().encode("PGDMP fake custom archive of the night");

interface Called {
  name: string;
  args: readonly string[];
  env?: Record<string, string>;
}

/** Programs that stand in for the image's: age "encrypts" with a mark it checks when it opens. */
function fakePrograms(options: { dumpExit?: () => number } = {}) {
  const calls: Called[] = [];
  const program =
    (
      name: string,
      behave: (input: Uint8Array | null, args: readonly string[]) => { out: Uint8Array; code: number },
    ): Program =>
    (args, opts = {}) => {
      calls.push({ name, args, env: opts.env });
      const stdin = opts.input ? new PassThrough() : null;
      const stdout = new PassThrough();
      const exited = (async () => {
        const input = stdin ? await collect(stdin as Readable) : null;
        const { out, code } = behave(input, args);
        stdout.end(Buffer.from(out));
        return { code, errors: 0 };
      })();
      return { stdin, stdout, exited };
    };
  const mark = Buffer.from("age-fake:");
  const programs: Programs = {
    pg_dump: program("pg_dump", () => ({ out: DUMP, code: options.dumpExit?.() ?? 0 })),
    age: program("age", (input, args) => {
      const bytes = Buffer.from(input ?? new Uint8Array());
      if (args.includes("-d")) {
        const opened = bytes.subarray(0, mark.length).equals(mark);
        return { out: opened ? bytes.subarray(mark.length) : new Uint8Array(), code: opened ? 0 : 1 };
      }
      return { out: Buffer.concat([mark, bytes]), code: args.filter((a) => a === "-r").length >= 2 ? 0 : 1 };
    }),
    pg_restore: program("pg_restore", (input) => ({
      out: new Uint8Array(),
      code:
        Buffer.from(input ?? new Uint8Array())
          .subarray(0, 5)
          .toString() === "PGDMP"
          ? 0
          : 1,
    })),
    initdb: program("initdb", () => ({ out: new Uint8Array(), code: 1 })),
    pg_ctl: program("pg_ctl", () => ({ out: new Uint8Array(), code: 1 })),
  };
  return { programs, calls };
}

describe.skipIf(!url)("the copies outside the vendor", () => {
  let admin: Sql;
  let work: Sql;
  let bucket: FakeObjectStore;
  let files: FakeObjectStore;
  let workDir: string;
  let memoryDir: string;
  let firm: string;
  let other: string;
  let member: string;
  const fake = fakePrograms();
  let env: CopiasEnv;

  beforeAll(async () => {
    admin = postgres(url ?? "", { max: 1, prepare: false, onnotice: () => {} });
    work = postgres(url ?? "", { max: 3, prepare: false, onnotice: () => {}, ...asWorker });
    bucket = new FakeObjectStore({ bucket: "copias", maxBytes: 10 * 1024 * 1024 });
    files = new FakeObjectStore({ bucket: "firm-files" });
    workDir = await mkdtemp(path.join(os.tmpdir(), "copias-trabalho-"));
    memoryDir = await mkdtemp(path.join(os.tmpdir(), "copias-memoria-"));
    const [person] = await admin<{ id: string }[]>`select tests.person(${`copias.${randomUUID().slice(0, 8)}`}) as id`;
    member = person!.id;
    const [made] = await admin<{ id: string }[]>`select tests.firm('Escritório Cópias Teste', ${member}) as id`;
    firm = made!.id;
    // A second firm with its own person: the drill reads the two apart.
    const [second] = await admin<{ id: string }[]>`
      select tests.firm('Escritório Cópias Outro', tests.person(${`copias.b.${randomUUID().slice(0, 8)}`})) as id`;
    other = second!.id;
    env = {
      programs: fake.programs,
      store: () => bucket,
      files: () => files,
      recipients: RECIPIENTS,
      identity: IDENTITY,
      dumpUrl: "postgresql://postgres:segredo-do-teste@banco.exemplo.test:5432/postgres?sslmode=require",
      workDir,
      memoryDir,
      // The drill restores "into" this very database: what it reads there is the check under test.
      cluster: { start: async () => ({ sql: admin, env: {}, stop: async () => undefined }) },
      metrics: { url: "https://projeto.exemplo.test", key: "chave-do-teste" },
      fetch: (async (url: string | URL | Request, init?: RequestInit) => {
        asked.push({ url: String(url), auth: new Headers(init?.headers).get("authorization") ?? "" });
        return new Response(METRICS, { status: 200 });
      }) as typeof fetch,
    };
  });

  afterAll(async () => {
    if (!admin) return;
    await admin.begin(async (tx) => {
      await tx`select set_config('app.erasure', 'on', true)`;
      await tx`delete from core.firms where id in (${firm}, ${other})`;
    });
    await admin`delete from ops.jobs where locked_by = 'costura-copias'`;
    await work.end({ timeout: 5 });
    await admin.end({ timeout: 5 });
    await rm(workDir, { recursive: true, force: true });
    await rm(memoryDir, { recursive: true, force: true });
  });

  /** A job of the kind, running as the worker reserved it. */
  async function job(kind: string, key = `costura-copias-${randomUUID()}`, attempts = 1): Promise<JobRow> {
    const [row] = await admin<JobRow[]>`
      insert into ops.jobs (kind, lane, key, state, attempts, locked_until, locked_by)
      values (${kind}, 'copias', ${key}, 'running', ${attempts}, now() + interval '1 hour', 'costura-copias')
      returning id, kind, lane, org_id, key, payload, attempts, locked_until`;
    return row!;
  }

  /** The handler as the runtime calls it, its effect applied in the worker's own transaction. */
  /** The project's metrics as the endpoint answers them: three quarters of the swap in use, memory and pool fine. */
  const METRICS = [
    "# HELP node_memory_SwapTotal_bytes Memory information field SwapTotal_bytes.",
    "node_memory_SwapTotal_bytes 1073741824",
    "node_memory_SwapFree_bytes 268435456",
    "node_memory_MemTotal_bytes 4294967296",
    "node_memory_MemAvailable_bytes 2147483648",
    'pg_stat_database_num_backends{datname="postgres",server="localhost:5432"} 12',
    'pg_stat_database_num_backends{datname="template1",server="localhost:5432"} 0',
    "pg_settings_max_connections 90",
  ].join("\n");
  const asked: { url: string; auth: string }[] = [];

  async function run(row: JobRow) {
    const ctx: JobContext = { job: row, sql: work, signal: new AbortController().signal, log: () => {} };
    const effect = await copiasHandlers(env)[row.kind]!(ctx);
    if (effect) await work.begin((tx) => effect(tx));
  }

  it("reads the project's metrics with the secret key, and alerts the swap past its line", async () => {
    const row = await job("ops.metrics_read");
    await run(row);
    expect(asked.at(-1)?.url).toBe("https://projeto.exemplo.test/customer/v1/privileged/metrics");
    expect(asked.at(-1)?.auth).toBe(`Basic ${Buffer.from("service_role:chave-do-teste").toString("base64")}`);
    const alerts = await admin<{ kind: string; code: string }[]>`
      select kind, code from ops.alerts where kind in ('db_swap', 'db_memory', 'db_connections', 'pool_waiting')
      order by kind`;
    expect(alerts.map((a) => a.kind)).toEqual(["db_swap"]);
    expect(alerts[0]?.code).toBe("75");
  });

  it("dumps the night encrypted before it is kept, with its size, hash, place and tables", async () => {
    const row = await job("ops.dump");
    await run(row);
    const [made] = await admin<
      {
        state: string;
        bytes: string;
        sha256: string;
        object_key: string;
        place: string;
        census: Record<string, number>;
        tables: number;
      }[]
    >`
      select state, bytes, sha256, object_key, place, census, tables from ops.backup_runs where job_id = ${row.id}`;
    expect(made?.state).toBe("done");
    const kept = bucket.objects.get(made!.object_key);
    expect(kept, "one object of the night in the bucket").toBeTruthy();
    expect(Buffer.from(kept!.bytes).toString()).toMatch(/^age-fake:PGDMP/u);
    expect(Number(made!.bytes)).toBe(kept!.bytes.byteLength);
    expect(made!.sha256).toBe(createHash("sha256").update(kept!.bytes).digest("hex"));
    expect(made!.place).toBe("copias");
    expect(made!.object_key).toMatch(/^despejos\/\d{8}T\d{9}Z-\d+\.dump\.age$/u);
    expect(made!.tables).toBeGreaterThan(100);
    expect(Object.keys(made!.census)).toContain("cases.cases");
    expect(Object.keys(made!.census)).not.toContain("custody.secrets");
    // pg_dump got the plan's exclusions, and its login by the environment, never on the command line.
    const dump = fake.calls.findLast((c) => c.name === "pg_dump")!;
    expect(dump.args).toContain("--exclude-table-data=auth.mfa_factors");
    expect(dump.args).toContain("--exclude-table-data=custody.*");
    expect(dump.args.join(" ")).not.toMatch(/segredo-do-teste|banco\.exemplo/u);
    expect(dump.env?.PGPASSWORD).toBe("segredo-do-teste");
    expect(fake.calls.findLast((c) => c.name === "age")!.args.filter((a) => a === "-r")).toHaveLength(2);
    // Nothing is left on the copies' disk.
    expect(await readdir(workDir)).toEqual([]);
  });

  it("keeps the code of a dump that failed, and alerts the operators on its last try", async () => {
    const failing: CopiasEnv = { ...env, programs: fakePrograms({ dumpExit: () => 1 }).programs };
    const row = await job("ops.dump", undefined, 2);
    const ctx: JobContext = { job: row, sql: work, signal: new AbortController().signal, log: () => {} };
    await expect(copiasHandlers(failing)["ops.dump"]!(ctx)).rejects.toMatchObject({ code: "dump_failed" });
    const [failed] = await admin<{ state: string; error_code: string }[]>`
      select state, error_code from ops.backup_runs where job_id = ${row.id}`;
    expect(failed).toEqual({ state: "failed", error_code: "dump_failed" });
    const [alert] = await admin<{ count: number }[]>`
      select sum(count)::int as count from ops.alerts where kind = 'backup_failed' and key = 'ops.dump' and code = 'dump_failed'`;
    expect(alert?.count).toBeGreaterThan(0);
    expect(bucket.objects.size).toBe(1);
  });

  it("never makes a copy with less than the two public keys", async () => {
    const one: CopiasEnv = { ...env, recipients: RECIPIENTS.slice(0, 1) };
    const row = await job("ops.dump", undefined, 2);
    const ctx: JobContext = { job: row, sql: work, signal: new AbortController().signal, log: () => {} };
    await expect(copiasHandlers(one)["ops.dump"]!(ctx)).rejects.toMatchObject({ code: "recipients_missing" });
  });

  it("copies a firm's kept file encrypted, and removes the copy once the file left", async () => {
    const id = randomUUID();
    const filePath = `org/${firm}/reading/${id}`;
    const missing = randomUUID();
    await admin`
      insert into docs.files (id, org_id, bucket, path, purpose, name, mime, bytes, sha256, state, measured_at, finished_at)
      values (${id}, ${firm}, 'firm-files', ${filePath}, 'reading', 'documento', 'application/pdf', 15, ${"a".repeat(64)},
              'stored', now(), now()),
             (${missing}, ${firm}, 'firm-files', ${`org/${firm}/reading/${missing}`}, 'reading', 'documento',
              'application/pdf', 15, ${"a".repeat(64)}, 'stored', now(), now())`;
    files.place(filePath, new TextEncoder().encode("%PDF-1.4\n%%EOF\n"), "application/pdf");
    await run(await job("ops.files_sync"));
    const key = `arquivos/firm-files/${filePath}.age`;
    expect(Buffer.from(bucket.objects.get(key)!.bytes).toString()).toMatch(/^age-fake:%PDF/u);
    const [synced] = await admin<{ object_key: string; removed_at: Date | null }[]>`
      select object_key, removed_at from ops.file_sync where file_id = ${id}`;
    expect(synced).toEqual({ object_key: key, removed_at: null });
    const [notThere] = await admin<
      { n: number }[]
    >`select count(*)::int as n from ops.file_sync where file_id = ${missing}`;
    expect(notThere?.n, "a file the store does not have is not said copied").toBe(0);

    await admin`delete from docs.files where id in (${id}, ${missing})`;
    await run(await job("ops.files_sync"));
    expect(bucket.objects.has(key), "the erasure reached the copy").toBe(false);
    const [removed] = await admin<{ removed: boolean }[]>`
      select removed_at is not null as removed from ops.file_sync where file_id = ${id}`;
    expect(removed?.removed).toBe(true);
  });

  it("appends an erasure to the log outside, once", async () => {
    const [line] = await admin<{ id: string }[]>`
      select private.erasure_line('account', ${firm}::uuid, ${randomUUID()}::uuid) as id`;
    await run({ ...(await job("ops.erasure_log", String(line!.id))) });
    const keys = [...bucket.objects.keys()].filter(
      (k) => k.startsWith(ERASURES_PREFIX) && k.endsWith(`-${line!.id}.json`),
    );
    expect(keys).toHaveLength(1);
    const text = new TextDecoder().decode(bucket.objects.get(keys[0]!)!.bytes);
    expect(JSON.parse(text)).toMatchObject({ v: 1, id: String(line!.id), kind: "account", firm });
    const [logged] = await admin<
      { object_key: string }[]
    >`select object_key from ops.erasure_lines where id = ${line!.id}`;
    expect(logged?.object_key).toBe(keys[0]);
    // Its job, if run again, finds the line already outside and writes nothing more.
    await admin`delete from ops.jobs where kind = 'ops.erasure_log' and key = ${String(line!.id)}`;
    await run(await job("ops.erasure_log", String(line!.id)));
    expect([...bucket.objects.keys()].filter((k) => k.endsWith(`-${line!.id}.json`))).toHaveLength(1);
  });

  it("restores the latest dump, replays the erasures since it before any read, and checks two firms apart", async () => {
    // The census the dump carried, held to what this database surely has, and an erasure done after the dump.
    await admin`
      update ops.backup_runs set census = '{"core.firms": 10, "core.memberships": 10, "cases.cases": 0}'::jsonb
      where id = (select id from ops.backup_runs where kind = 'dump' and state = 'done' and removed_at is null
                  order by started_at desc, id desc limit 1)`;
    const [person] = await admin<{ id: string }[]>`
      insert into core.people (org_id, full_name, cpf, email, phone)
      values (${firm}, 'Pessoa do Ensaio Teste', '52998224725', 'ensaio@exemplo.test', '62999990077') returning id`;
    const at = new Date();
    const line = { id: "999999990", kind: "person" as const, firm, subject: person!.id, done_at: at.toISOString() };
    await bucket.write(
      `${ERASURES_PREFIX}${at
        .toISOString()
        .replace(/[-:]/gu, "")
        .replace(/\.(\d{3})Z$/u, "$1Z")}-999999990.json`,
      new TextEncoder().encode(textOf(line)),
      "application/json",
    );

    const row = await job("ops.restore_drill");
    await run(row);
    const [drill] = await admin<
      {
        state: string;
        report_code: string;
        storage: string;
        tables_restored: number;
        erasures_replayed: number;
        isolation: { ok: boolean; firms: number; tables: number; leaks: string[]; failed: string[] };
      }[]
    >`select state, report_code, storage, tables_restored, erasures_replayed, isolation
      from ops.restore_drills where job_id = ${row.id}`;
    expect(drill?.isolation.leaks, "no row of another firm").toEqual([]);
    expect(drill?.isolation.failed).toEqual([]);
    expect(drill).toMatchObject({ state: "passed", report_code: "passed", storage: "memory", tables_restored: 3 });
    expect(drill!.erasures_replayed).toBeGreaterThanOrEqual(1);
    expect(drill!.isolation.firms).toBe(2);
    expect(drill!.isolation.tables).toBeGreaterThan(50);
    const [erased] = await admin<{ email: string | null; erased: boolean }[]>`
      select email, erased_at is not null as erased from core.people where id = ${person!.id}`;
    expect(erased, "the erasure was done again in the copy").toEqual({ email: null, erased: true });
    // The drill's key and copy are gone.
    expect(await readdir(memoryDir)).toEqual([]);
    expect(fake.calls.findLast((c) => c.name === "age")!.args).toContain("-d");
  });

  it("fails a drill whose copy lacks a table it carried, and alerts the operators", async () => {
    await admin`
      update ops.backup_runs set census = '{"core.firms": 10, "core.tabela_que_nao_existe": 1}'::jsonb
      where id = (select id from ops.backup_runs where kind = 'dump' and state = 'done' and removed_at is null
                  order by started_at desc, id desc limit 1)`;
    const row = await job("ops.restore_drill");
    await run(row);
    const [drill] = await admin<{ state: string; report_code: string }[]>`
      select state, report_code from ops.restore_drills where job_id = ${row.id}`;
    expect(drill).toEqual({ state: "failed", report_code: "tables_missing" });
    const [alert] = await admin<{ n: number }[]>`
      select count(*)::int as n from ops.alerts where kind = 'drill_failed' and code = 'tables_missing'`;
    expect(alert?.n).toBeGreaterThan(0);
  });

  it("fails a drill without the drill's key, and never opens the copy", async () => {
    const before = fake.calls.length;
    const row = await job("ops.restore_drill");
    const ctx: JobContext = { job: row, sql: work, signal: new AbortController().signal, log: () => {} };
    await copiasHandlers({ ...env, identity: null })["ops.restore_drill"]!(ctx);
    const [drill] = await admin<
      { report_code: string }[]
    >`select report_code from ops.restore_drills where job_id = ${row.id}`;
    expect(drill?.report_code).toBe("identity_missing");
    expect(fake.calls.length).toBe(before);
  });
});
