// What a domain declares about a kind of work (docs/PLANO.md 4.5). The declaration is data: work/kinds.ts of each
// domain holds only these objects, with no import but types, so the generator reads it without the app
// (npm run db:gen writes ops.job_kinds and ops.schedules from it). The handler lives apart, in work/handlers.ts.
import type { Sql, TransactionSql } from "postgres";

export type Lane =
  | "send"
  | "core"
  | "ai-interactive"
  | "ai-background"
  | "ai-batch"
  | "external"
  | "browser"
  | "render"
  | "maintenance"
  | "copias";

export interface KindDeclaration {
  /** `<schema>.<action>`, a neutral name (E16). */
  kind: string;
  lane: Lane;
  /** E, by event; I, by a stored instant; P, periodic. */
  trigger: "E" | "I" | "P";
  /** Seconds the reservation lasts: always longer than the longest call the handler makes. */
  leaseSeconds: number;
  maxAttempts: number;
  /** The wait before each new try, in seconds; the last one repeats. */
  backoffSeconds: readonly number[];
  /** For a periodic kind: the cadence, as a PostgreSQL interval ("10 minutes"). */
  every?: string;
  /**
   * For a kind by event or by stored instant: the SQL function, with no arguments and answering how many jobs it
   * enqueued, that asks the domain's rows again what is due and has no job (the queue is never the truth). A kind by
   * event is asked once an hour (ops.reconcile); a kind by instant at every tick.
   */
  reconciler?: string;
  source?: string;
  moduleKey?: string;
  perFirmCap?: number;
}

export interface JobRow {
  /** A bigint, which postgres.js gives as a string. */
  id: string;
  kind: string;
  lane: Lane;
  org_id: string | null;
  key: string;
  payload: Record<string, unknown>;
  attempts: number;
  locked_until: Date;
}

export type Log = (event: string, data?: Record<string, unknown>) => void;

export interface JobContext {
  job: JobRow;
  /** The worker's pool, for reads and for calls outside the final transaction. */
  sql: Sql;
  /** Aborted before the reservation ends. */
  signal: AbortSignal;
  log: Log;
}

/**
 * Does the work; external calls happen here, outside any transaction. What it returns, if anything, is applied in
 * the same transaction that closes the job (worker.finish), so the effect and the end of the job commit together.
 */
export type Handler = (ctx: JobContext) => Promise<void | ((tx: TransactionSql) => Promise<void>)>;

export interface WorkerKind extends KindDeclaration {
  handler: Handler;
}

/** A failure that another try cannot fix: the job dies at once. Its code is kept, never its message. */
export class PermanentError extends Error {
  readonly code: string;
  constructor(code: string) {
    super(code);
    this.code = code;
  }
}

/**
 * Not now, for a reason outside the job (the AI provider down, the month's quota of AI): the job is queued again for
 * `until`, with its attempt given back (worker.defer), so a pause the firm did not cause never spends its tries.
 */
export class DeferError extends Error {
  readonly code: string;
  readonly until: Date;
  constructor(code: string, until: Date) {
    super(code);
    this.code = code;
    this.until = until;
  }
}
