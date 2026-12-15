// The worker's loop (rule 6; docs/PLANO.md 4.5). One process per kind of process per database, held by an advisory
// lock on a session connection; it sleeps until a NOTIFY on "jobs", the next due time or the next tick, whichever
// comes first. An idle minute costs one statement: the tick, which also says when to wake. It reserves only the kinds
// it knows, runs each handler with a deadline inside the reservation, and closes the job in the same transaction that
// applies the handler's effect. A failure keeps its code, never its message. When the database does not answer it
// waits longer each time and says so once, never hammering it.
import type { Sql } from "postgres";
import { DeferError, PermanentError, type JobRow, type Log, type WorkerKind } from "./types.ts";

export interface WorkerOptions {
  /** The kind of process ("worker", "navegador", "render"); one of each per database. */
  process: string;
  lanes: readonly string[];
  kinds: readonly WorkerKind[];
  /** The pool for the work (transaction pooler). */
  work: Sql;
  /** Session connections (session pooler): the lock and LISTEN. */
  session: Sql;
  host?: string;
  commit?: string;
  tickMs?: number;
  /** How many jobs one reservation asks for at most. */
  batch?: number;
  /** Fold the marks on their NOTIFY, after a short wait to gather (the worker process does; the others do not). */
  foldMarks?: boolean;
  log?: Log;
}

export interface RunningWorker {
  stop(deadlineMs?: number): Promise<void>;
  /** Resolves when the loop has ended. */
  done: Promise<void>;
}

export class WorkerLeaseHeld extends Error {
  constructor(process: string) {
    super(`Another ${process} process holds this database.`);
    this.name = "WorkerLeaseHeld";
  }
}

const sleep = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve) => {
    if (signal.aborted) return resolve();
    const timer = setTimeout(resolve, Math.max(0, ms));
    signal.addEventListener("abort", () => (clearTimeout(timer), resolve()), { once: true });
  });

/** The code of a failure, never its text: a message may carry a person's data. */
export function failureCode(error: unknown): string {
  if (error instanceof PermanentError || error instanceof DeferError) return error.code;
  const code = (error as { code?: unknown } | null)?.code;
  if (typeof code === "string" && /^[A-Za-z0-9_.-]{1,64}$/u.test(code)) return code;
  if ((error as { name?: string } | null)?.name === "AbortError") return "deadline";
  return "handler_error";
}

export async function startWorker(options: WorkerOptions): Promise<RunningWorker> {
  const { process, lanes, kinds, work, session } = options;
  const tickMs = options.tickMs ?? 60_000;
  const batch = options.batch ?? 10;
  const log: Log = options.log ?? (() => {});
  const names = kinds.map((k) => k.kind);
  const byKind = new Map(kinds.map((k) => [k.kind, k]));
  const lockKey = `worker:${process}`;

  const lease = await session.reserve();
  const [held] = await lease<{ ok: boolean }[]>`select pg_try_advisory_lock(hashtext(${lockKey})) as ok`;
  if (!held?.ok) {
    lease.release();
    throw new WorkerLeaseHeld(process);
  }
  // The pooler does not carry the name given at connection; one set afterwards shows in pg_stat_activity (measure 3).
  await lease`select set_config('application_name', ${process}, false)`;

  const stopping = new AbortController();
  let wakeUp: (() => void) | null = null;
  let pending = true; // something may be due: claim on the first turn
  const wake = () => {
    pending = true;
    wakeUp?.();
  };
  const listening = await session.listen("jobs", () => wake());

  // The marks: a firm turned dirty notifies "marcas"; 300 ms gathers a burst of writes into one fold. The tick folds
  // too, as the net.
  let foldTimer: ReturnType<typeof setTimeout> | null = null;
  const fold = async () => {
    foldTimer = null;
    try {
      const [row] = await work<{ n: number }[]>`select worker.fold_marks(200) as n`;
      if (row?.n) log("marks_folded", { firms: row.n });
    } catch (error) {
      log("fold_failed", { code: failureCode(error) });
    }
  };
  const listeningMarks = options.foldMarks
    ? await session.listen("marcas", () => {
        foldTimer ??= setTimeout(() => void fold(), 300);
      })
    : null;

  const inflight = new Set<Promise<void>>();
  let nextTickAt = 0;
  let nextDue: number | null = null;
  let failures = 0;

  async function runJob(job: JobRow) {
    const kind = byKind.get(job.kind);
    const controller = new AbortController();
    const budget = job.locked_until.getTime() - Date.now() - 5_000;
    const timer = setTimeout(() => controller.abort(), Math.max(1_000, budget));
    const started = Date.now();
    try {
      if (!kind) throw new PermanentError("kind_unknown");
      const apply = await kind.handler({ job, sql: work, signal: controller.signal, log });
      const ok = await work.begin(async (tx) => {
        if (apply) await apply(tx);
        const [row] = await tx<{ ok: boolean }[]>`select worker.finish(${job.id}, ${process}) as ok`;
        if (!row?.ok) throw Object.assign(new Error("lease_lost"), { code: "lease_lost" });
        return true;
      });
      log("job_done", { kind: job.kind, id: job.id, ms: Date.now() - started, ok });
    } catch (error) {
      const code = failureCode(error);
      if (code === "lease_lost") {
        log("job_lease_lost", { kind: job.kind, id: job.id });
      } else if (error instanceof DeferError) {
        const [row] = await work<{ outcome: string }[]>`
          select worker.defer(${job.id}, ${process}, ${error.until}, ${code}) as outcome`.catch(() => [
          { outcome: "unrecorded" },
        ]);
        log("job_deferred", {
          kind: job.kind,
          id: job.id,
          code,
          until: error.until.toISOString(),
          outcome: row?.outcome,
        });
      } else {
        const retry = !(error instanceof PermanentError);
        const [row] = await work<{ outcome: string }[]>`
          select worker.fail(${job.id}, ${process}, ${code}, ${retry}) as outcome`.catch(() => [
          { outcome: "unrecorded" },
        ]);
        log("job_failed", { kind: job.kind, id: job.id, code, outcome: row?.outcome });
      }
    } finally {
      clearTimeout(timer);
      wake(); // a slot is free, and the subject may have another run waiting
    }
  }

  async function turn() {
    const now = Date.now();
    if (now >= nextTickAt) {
      const [row] = await work<
        { tick: { next_due: string | null; scheduled: number; expired: number; reconciled: number } }[]
      >`
        select worker.tick(${process}, ${names}, ${options.host ?? null}, ${options.commit ?? null}, ${lanes}) as tick`;
      nextTickAt = now + tickMs;
      nextDue = row?.tick.next_due ? Date.parse(row.tick.next_due) : null;
      if (row && (row.tick.scheduled > 0 || row.tick.expired > 0 || row.tick.reconciled > 0)) pending = true;
      if (row?.tick.expired) log("leases_expired", { count: row.tick.expired });
      if (row?.tick.reconciled) log("instants_reconciled", { count: row.tick.reconciled });
    }
    if (nextDue !== null && nextDue <= Date.now()) pending = true;
    if (!pending) return;
    pending = false;
    let took = 0;
    const askedAt = Date.now();
    for (;;) {
      const rows = await work<JobRow[]>`
        select * from worker.claim(${process}, ${names}, ${lanes}, ${batch})`;
      for (const job of rows) {
        const running = runJob(job).finally(() => inflight.delete(running));
        inflight.add(running);
      }
      took += rows.length;
      if (rows.length < batch) break;
    }
    const [due] = await work<{ at: Date | null }[]>`select worker.next_due(${names}) as at`;
    nextDue = due?.at ? due.at.getTime() : null;
    // Work due before this turn asked that it still could not take (its lane full, its subject running, a lane of
    // another process): waiting for its time again would ask at once, over and over. A job that ends here wakes the
    // loop, a new one notifies, and the tick asks again within a minute.
    if (took === 0 && nextDue !== null && nextDue < askedAt) nextDue = null;
    if (took) log("claimed", { count: took });
  }

  async function loop() {
    while (!stopping.signal.aborted) {
      try {
        await turn();
        if (failures) log("database_back", { after: failures });
        failures = 0;
      } catch (error) {
        failures += 1;
        if (failures === 1 || failures % 10 === 0) log("database_unreachable", { code: failureCode(error), failures });
        await sleep(Math.min(60_000, 1_000 * 2 ** Math.min(failures - 1, 6)), stopping.signal);
        continue;
      }
      if (pending) continue;
      const until = Math.min(nextTickAt, nextDue ?? Number.POSITIVE_INFINITY);
      await new Promise<void>((resolve) => {
        wakeUp = resolve;
        void sleep(until - Date.now(), stopping.signal).then(resolve);
      });
      wakeUp = null;
    }
  }

  const done = loop();

  return {
    done,
    async stop(deadlineMs = 25_000) {
      stopping.abort();
      wakeUp?.();
      await done;
      const deadline = new Promise<void>((resolve) => setTimeout(resolve, deadlineMs).unref());
      await Promise.race([Promise.allSettled([...inflight]), deadline]);
      if (foldTimer) clearTimeout(foldTimer);
      await listening.unlisten().catch(() => {});
      await listeningMarks?.unlisten().catch(() => {});
      await lease`select pg_advisory_unlock(hashtext(${lockKey}))`.catch(() => {});
      lease.release();
      log("stopped", { inflight: inflight.size });
    },
  };
}
