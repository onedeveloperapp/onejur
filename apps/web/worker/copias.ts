// The copies' process on the VPS (docs/PLANO.md 4.5 and 4.8, E14; parity OP-033, OP-034, PL-018, PL-019, PL-A08): the
// lane `copias` alone, in a process of its own beside the worker, the only one with copias.env: the `postgres` login
// for pg_dump (DUMP_DATABASE_URL; a role of its own gets no use of `auth` in Supabase), Storage's S3 key, the bucket
// outside the vendor's key, the two public keys every copy is encrypted to and the drill's private key. No AI key, no
// VAULT_KEYS. It runs pg_dump, pg_restore, initdb and pg_ctl of PostgreSQL 17 and age from its image
// (infra/copias/Dockerfile). At each start it turns on its schedules and queues the erasures that waited for it.
// Bundled by worker/build.mjs as copias.mjs.
import os from "node:os";
import postgres from "postgres";
import { POOLED } from "../src/infra/pooler.ts";
import { backupStore, objectReader } from "../src/infra/storage.ts";
import { copiasEnvFrom, copiasHandlers } from "../src/infra/worker/copias.ts";
import { registry } from "../src/infra/worker/registry.ts";
import { startWorker } from "../src/infra/worker/runtime.ts";

const LANES = ["copias"];

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set`);
  return value;
}

const log = (event: string, data?: Record<string, unknown>) =>
  console.log(JSON.stringify({ at: new Date().toISOString(), event, ...data }));

const work = postgres(required("DATABASE_URL"), {
  ...POOLED,
  max: Number(process.env.WORKER_POOL ?? 2),
  query_timeout: 120,
  ssl: process.env.DATABASE_SSL === "off" ? false : "require",
  idle_timeout: 20,
  max_lifetime: 30 * 60,
  connect_timeout: 15,
  onnotice: () => {},
});
const session = postgres(required("DATABASE_SESSION_URL"), {
  max: 2,
  prepare: false,
  ssl: process.env.DATABASE_SSL === "off" ? false : "require",
  connect_timeout: 15,
  onnotice: () => {},
});

const env = copiasEnvFrom(process.env, { store: backupStore, files: objectReader });
// What is missing is said once at the start, by name, never a value: a copy is never made with less.
const missing = [
  env.dumpUrl ? null : "DUMP_DATABASE_URL",
  env.recipients.length >= 2 ? null : "BACKUP_PUBLIC_KEYS",
  env.identity ? null : "BACKUP_DRILL_IDENTITY",
  process.env.BACKUP_S3_KEY_ID ? null : "BACKUP_S3_KEY_ID",
].filter(Boolean);
if (missing.length) log("copias_missing", { names: missing });

const own = copiasHandlers(env);
const kinds = registry().map((kind) => (own[kind.kind] ? { ...kind, handler: own[kind.kind]! } : kind));

const worker = await startWorker({
  process: "copias",
  lanes: LANES,
  kinds,
  work,
  session,
  foldMarks: false,
  host: os.hostname(),
  commit: process.env.COMMIT ?? "local",
  log,
}).catch((error: unknown) => {
  log("start_failed", { name: (error as Error)?.name ?? "error" });
  process.exit(1);
});
log("started", { lanes: LANES, commit: process.env.COMMIT ?? "local" });

// The copies' schedules, off until a copies' process exists here, are turned on; the erasures that waited are queued.
await work<{ started: Record<string, number> }[]>`select worker.copias_started() as started`
  .then(([row]) => log("copias_on", row?.started ?? {}))
  .catch((error: unknown) => log("copias_on_failed", { name: (error as Error)?.name ?? "error" }));

let stopping = false;
for (const signal of ["SIGTERM", "SIGINT"] as const) {
  process.on(signal, () => {
    if (stopping) return;
    stopping = true;
    void worker
      .stop(60_000)
      .then(() => Promise.all([work.end({ timeout: 5 }), session.end({ timeout: 5 })]))
      .then(() => process.exit(0));
  });
}
