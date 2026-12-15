// The nightly dump (ops.dump; docs/PLANO.md 4.8; parity OP-033, PL-018, PL-A08): pg_dump in its custom format by the
// `postgres` login, with the plan's exclusions (plan.ts), piped through age to the two public keys before anything
// touches a disk, written encrypted to the copies' folder while its size and SHA-256 are measured, sent to the bucket
// outside the vendor as one object of the night, and recorded with its size, hash, place, the tables it holds and the
// catalog's estimate of each (what the drill checks). The dumps past their nights leave the bucket, and with them the
// erasures' lines older than every dump kept. A failure keeps its code; the last try alerts the operators.
import { createReadStream, createWriteStream } from "node:fs";
import { mkdir, rm } from "node:fs/promises";
import path from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import type { Sql, TransactionSql } from "postgres";
import { failureCode } from "../../../infra/worker/runtime.ts";
import { PermanentError, type Handler } from "../../../infra/worker/types.ts";
import { ERASURES_PREFIX, dumpKey, encryptor, measuring, stampOf, type CopiasEnv } from "./env.ts";
import { kinds } from "./kinds.ts";
import { copiedTables, dumpArguments, TABLE_SCHEMAS } from "./plan.ts";
import { libpqEnv } from "./programs.ts";

const attemptsOf = (kind: string): number => kinds.find((k) => k.kind === kind)?.maxAttempts ?? 1;

/** A code of a step that failed, kept on the run. */
const failed = (code: string) => Object.assign(new Error(code), { code });

interface Census {
  tables: number;
  census: Record<string, number>;
}

/** The tables the dump carries and the catalog's estimate of each one's rows (-1 when never measured). */
async function censusOf(sql: Sql): Promise<{ census: Census; authTables: string[] }> {
  const rows = await sql<{ schema: string; table: string; estimate: string }[]>`
    select n.nspname as schema, c.relname as table, greatest(c.reltuples, -1)::bigint as estimate
    from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where c.relkind in ('r', 'p') and not c.relispartition
      and (n.nspname = any (${[...TABLE_SCHEMAS]}::text[]) or n.nspname = 'auth')`;
  const copied = new Set(copiedTables(rows));
  const census: Record<string, number> = {};
  for (const row of rows) {
    const name = `${row.schema}.${row.table}`;
    if (copied.has(name)) census[name] = Number(row.estimate);
  }
  return {
    census: { tables: copied.size, census },
    authTables: rows.filter((r) => r.schema === "auth").map((r) => r.table),
  };
}

/** pg_dump | age > file, measured as it is written. Answers its size and SHA-256. */
async function encryptedDump(env: CopiasEnv, args: string[], file: string, signal: AbortSignal) {
  if (!env.dumpUrl) throw new PermanentError("dump_url_missing");
  const age = encryptor(env);
  const dump = env.programs.pg_dump(args, { env: libpqEnv(env.dumpUrl) });
  const measure = measuring();
  const aborted = () => {
    dump.stdout.destroy();
    age.stdout.destroy();
  };
  signal.addEventListener("abort", aborted, { once: true });
  try {
    const feeding = pipeline(dump.stdout, age.stdin!).catch(() => undefined);
    const writing = pipeline(age.stdout, measure.stream, createWriteStream(file, { mode: 0o600 })).then(
      () => null,
      () => "dump_write_failed",
    );
    const [dumped, encrypted, wrote] = await Promise.all([dump.exited, age.exited, writing, feeding]);
    if (signal.aborted) throw failed("deadline");
    if (dumped.code !== 0) throw failed("dump_failed");
    if (encrypted.code !== 0) throw failed("encrypt_failed");
    if (wrote) throw failed(wrote);
    return measure.result();
  } finally {
    signal.removeEventListener("abort", aborted);
  }
}

/** The dumps past their nights leave the bucket; so do the erasures' lines older than every dump kept. */
async function keepNights(env: CopiasEnv, sql: Sql, signal: AbortSignal): Promise<string[]> {
  const [row] = await sql<{ keep: { expired: { id: string; object_key: string }[]; oldest_kept: string | null } }[]>`
    select worker.backup_keep() as keep`;
  const expired = row?.keep.expired ?? [];
  const store = env.store();
  const removed: string[] = [];
  for (const one of expired) {
    const gone = await store.remove([one.object_key], signal);
    if (gone.ok) removed.push(String(one.id));
  }
  const oldest = row?.keep.oldest_kept ? new Date(row.keep.oldest_kept) : null;
  if (oldest) {
    // A margin of a day: a line is dropped only when no dump kept could need it again.
    const before = `${ERASURES_PREFIX}${stampOf(new Date(oldest.getTime() - 24 * 3600 * 1000))}`;
    const listed = await store.list(ERASURES_PREFIX, undefined, signal);
    if (listed.ok) {
      const old = listed.objects.map((o) => o.path).filter((p) => p < before);
      if (old.length) await store.remove(old, signal);
    }
  }
  return removed;
}

export function dumpHandler(env: CopiasEnv): Handler {
  return async ({ job, sql, signal, log }) => {
    const [started] = await sql<{ run: string }[]>`select worker.backup_run_start('dump', ${job.id}) as run`;
    const run = String(started!.run);
    const at = (env.now ?? (() => new Date()))();
    const folder = path.join(env.workDir, `despejo-${run}`);
    const file = path.join(folder, "despejo.age");
    try {
      const { census, authTables } = await censusOf(sql);
      await mkdir(folder, { recursive: true, mode: 0o700 });
      const made = await encryptedDump(env, dumpArguments(authTables), file, signal);
      const key = dumpKey(at, run);
      const store = env.store();
      const sent = await store.writeStream(
        key,
        { ...made, open: () => Readable.toWeb(createReadStream(file)) as ReadableStream<Uint8Array> },
        "application/octet-stream",
        signal,
      );
      if (!sent.ok)
        throw sent.code === "refused" ? new PermanentError(`store_${sent.code}`) : failed(`store_${sent.code}`);
      const removed = await keepNights(env, sql, signal).catch(() => [] as string[]);
      log("dump_done", { run, bytes: made.bytes, tables: census.tables, removed: removed.length });
      const facts = { ...made, place: store.bucket, object_key: key, tables: census.tables, census: census.census };
      return async (tx: TransactionSql) => {
        await tx`select worker.backup_run_end(${run}::bigint, null, ${tx.json(facts as never)}::jsonb, false)`;
        if (removed.length) await tx`select worker.backups_removed(${removed}::bigint[])`;
      };
    } catch (error) {
      const code = failureCode(error);
      const last = error instanceof PermanentError || job.attempts >= attemptsOf("ops.dump");
      await sql`select worker.backup_run_end(${run}::bigint, ${code}, null, ${last})`.catch(() => undefined);
      log("dump_failed", { run, code, last });
      throw error;
    } finally {
      await rm(folder, { recursive: true, force: true }).catch(() => undefined);
    }
  };
}
