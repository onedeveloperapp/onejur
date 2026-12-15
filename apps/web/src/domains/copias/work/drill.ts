// The monthly drill (ops.restore_drill; docs/PLANO.md 4.8 and 13, "Restauração"; parity OP-033, OP-A12, PL-018): the
// latest dump kept outside is read back, its hash checked, opened by the drill's private key (only the copies' process
// holds it) and restored with pg_restore into a PostgreSQL 17 of its own, whose folder lives in memory (/dev/shm), or on
// a temporary disk when the dump passes ref.settings drill_memory_mb; before anything reads it, the erasures the log
// outside holds since the dump are done again (erasures.ts); then the tables the dump carried are checked and two firms
// are read apart under the copy's own policies (isolation.ts). The result is recorded, a drill that did not pass is
// alerted, and the copy is destroyed, whatever happened. The report's words (views/report.ts) say that a restore by
// such a dump makes each firm connect WhatsApp, the signatures and the court logins again, and each person enroll the
// factor and sign in again: the vault and the sessions are never in it.
import { mkdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import postgres from "postgres";
import { failureCode } from "../../../infra/worker/runtime.ts";
import type { Handler } from "../../../infra/worker/types.ts";
import { IDENTITY, measuring, type CopiasEnv, type DrillCluster } from "./env.ts";
import { linesSince, replay } from "./erasures.ts";
import { censusCheck, isolationCheck } from "./isolation.ts";
import type { Programs } from "./programs.ts";

/** The roles a dump of OneJur names in its grants and policies: created in the empty copy before it is restored. */
export const DRILL_ROLES = [
  "anon",
  "authenticated",
  "service_role",
  "authenticator",
  "operator",
  "app_server",
  "app_worker",
  "supabase_admin",
  "supabase_auth_admin",
  "supabase_storage_admin",
] as const;

/** The extensions OneJur's functions call, in the schema Supabase keeps them in. */
export const DRILL_EXTENSIONS = ["pgcrypto", "uuid-ossp"] as const;

/** Where a dump of this size is restored: memory while it is small, a temporary disk past the setting. */
export function storageFor(bytes: number, memoryMb: number): "memory" | "disk" {
  return bytes > memoryMb * 1024 * 1024 ? "disk" : "memory";
}

/** How long before the dump the erasures are read: replaying one the dump already holds changes nothing. */
export const ERASURE_MARGIN_MS = 60 * 60 * 1000;

interface Dump {
  run: number;
  object_key: string;
  bytes: number;
  sha256: string;
  at: string;
  tables: number | null;
  census: Record<string, number>;
}

/** The first thing that kept a drill from passing, as its report's code, or 'passed'. */
export function reportOf(facts: {
  sha_ok: boolean;
  decrypted: boolean;
  restored: boolean;
  missing: number;
  empty: number;
  unreadable: number;
  isolation_ok: boolean;
}): string {
  if (!facts.decrypted) return "decrypt_failed";
  if (!facts.sha_ok) return "sha256_mismatch";
  if (!facts.restored) return "restore_failed";
  if (facts.unreadable > 0) return "erasure_log_unreadable";
  if (facts.missing > 0) return "tables_missing";
  if (facts.empty > 0) return "tables_empty";
  if (!facts.isolation_ok) return "isolation_failed";
  return "passed";
}

/** The empty copy made ready for a dump of OneJur: the platform's roles and the extensions its functions call. */
async function prepare(sql: postgres.Sql): Promise<void> {
  for (const role of DRILL_ROLES) {
    await sql.unsafe(
      `do $ begin if not exists (select 1 from pg_roles where rolname = '${role}') then create role ${role} nologin noinherit${role === "service_role" ? " bypassrls" : ""}; end if; end $`,
    );
  }
  await sql.unsafe("create schema if not exists extensions");
  for (const extension of DRILL_EXTENSIONS)
    await sql.unsafe(`create extension if not exists "${extension}" with schema extensions`);
}

/**
 * A PostgreSQL 17 of the drill's own (initdb and pg_ctl of the image), on 127.0.0.1 inside the container only, handed
 * back ready for the dump (prepare).
 */
export function realCluster(programs: Programs, port = 55_432): DrillCluster {
  return {
    async start(folder) {
      const data = path.join(folder, "dados");
      await mkdir(folder, { recursive: true, mode: 0o700 });
      const init = programs.initdb(["-D", data, "-U", "postgres", "--auth=trust", "-E", "UTF8", "--locale=C"]);
      init.stdout.resume();
      if ((await init.exited).code !== 0) throw Object.assign(new Error("initdb_failed"), { code: "initdb_failed" });
      const options = [
        `-c listen_addresses=127.0.0.1 -p ${port} -c unix_socket_directories=${folder}`,
        "-c fsync=off -c full_page_writes=off -c synchronous_commit=off",
        "-c shared_buffers=64MB -c max_wal_size=1GB -c max_connections=10",
      ].join(" ");
      const start = programs.pg_ctl([
        "-D",
        data,
        "-w",
        "-t",
        "120",
        "-l",
        path.join(folder, "servidor.log"),
        "-o",
        options,
        "start",
      ]);
      start.stdout.resume();
      if ((await start.exited).code !== 0)
        throw Object.assign(new Error("drill_db_failed"), { code: "drill_db_failed" });
      const sql = postgres({
        host: "127.0.0.1",
        port,
        user: "postgres",
        database: "postgres",
        max: 2,
        ssl: false,
        prepare: false,
        onnotice: () => {},
      });
      await prepare(sql);
      return {
        sql,
        env: {
          PGHOST: "127.0.0.1",
          PGPORT: String(port),
          PGUSER: "postgres",
          PGDATABASE: "postgres",
          PGSSLMODE: "disable",
        },
        async stop() {
          await sql.end({ timeout: 5 }).catch(() => undefined);
          const stop = programs.pg_ctl(["-D", data, "-m", "immediate", "-w", "stop"]);
          stop.stdout.resume();
          await stop.exited;
        },
      };
    },
  };
}

export function drillHandler(env: CopiasEnv): Handler {
  return async ({ job, sql, signal, log }) => {
    const [row] = await sql<{ started: { drill: number; dump: Dump | null } }[]>`
      select worker.drill_start(${job.id}) as started`;
    const drill = String(row!.started.drill);
    const dump = row!.started.dump;
    // With no dump kept, the drill was recorded as failed and alerted by drill_start itself.
    if (!dump) return;
    const facts: Record<string, unknown> = {};
    let report = "drill_failed";
    const [knob] = await sql<{ mb: number | null }[]>`select (private.knobs() ->> 'drill_memory_mb')::int as mb`;
    const storage = storageFor(Number(dump.bytes), knob?.mb ?? 1024);
    facts.storage = storage;
    const folder = path.join(storage === "memory" ? env.memoryDir : env.workDir, `ensaio-${drill}`);
    const keyFile = path.join(env.memoryDir, `chave-ensaio-${drill}`);
    let copy: Awaited<ReturnType<DrillCluster["start"]>> | null = null;
    try {
      if (!env.identity || !IDENTITY.test(env.identity)) {
        report = "identity_missing";
        return;
      }
      await mkdir(env.memoryDir, { recursive: true, mode: 0o700 });
      await writeFile(keyFile, `${env.identity}\n`, { mode: 0o600 });
      copy = await env.cluster.start(folder, signal);

      // The object read back, measured, opened and restored in one stream: what was decrypted touches no disk but the
      // copy's own folder.
      const read = await env.store().readStream(dump.object_key, signal);
      if (!read.ok) {
        report = `store_${read.code}`;
        return;
      }
      const measure = measuring();
      const opened = env.programs.age(["-d", "-i", keyFile], { input: true });
      const restore = env.programs.pg_restore(["--no-owner", "--dbname=postgres"], {
        env: copy.env,
        input: true,
      });
      // Past its lease the restore is cut, and the copy destroyed below.
      signal.addEventListener(
        "abort",
        () => {
          opened.stdout.destroy();
          restore.stdin?.destroy();
        },
        { once: true },
      );
      const fetching = pipeline(Readable.fromWeb(read.stream as never), measure.stream, opened.stdin!).catch(
        () => "fetch",
      );
      const restoring = pipeline(opened.stdout, restore.stdin!).catch(() => "restore");
      const [decrypted, restored] = await Promise.all([opened.exited, restore.exited, fetching, restoring]);
      const made = measure.result();
      facts.restore_errors = restored.errors;

      // Before any read of the copy: the erasures since the dump, done again.
      const since = new Date(Date.parse(dump.at) - ERASURE_MARGIN_MS);
      const erasures = await linesSince(env.store(), since, signal);
      const replayed = restored.code === 0 || restored.code === 1 ? await replay(copy.sql, erasures.lines) : null;
      facts.erasures_replayed = replayed ? replayed.replayed : 0;

      const census = await censusCheck(copy.sql, dump.census ?? {});
      facts.tables_restored = census.restored;
      const isolation = await isolationCheck(copy.sql);
      facts.isolation = isolation;
      report = reportOf({
        sha_ok: made.sha256 === dump.sha256 && made.bytes === Number(dump.bytes),
        decrypted: decrypted.code === 0,
        // pg_restore answers 1 when a statement of Supabase's own was refused in a plain PostgreSQL: the census says
        // whether OneJur's tables came back.
        restored: (restored.code === 0 || restored.code === 1) && census.restored > 0,
        missing: census.missing.length,
        empty: census.empty.length,
        unreadable: erasures.unreadable,
        isolation_ok: isolation.ok,
      });
    } catch (error) {
      report = failureCode(error);
    } finally {
      if (copy) await copy.stop().catch(() => undefined);
      await rm(folder, { recursive: true, force: true }).catch(() => undefined);
      await rm(keyFile, { force: true }).catch(() => undefined);
      await sql`select worker.drill_end(${drill}::bigint, ${report}, ${sql.json(facts as never)}::jsonb)`;
      log("drill_done", { drill, report, storage });
    }
  };
}
