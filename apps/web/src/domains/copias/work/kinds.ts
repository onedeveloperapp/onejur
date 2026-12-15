// The copies' kinds of work (docs/PLANO.md 4.5, lane copias, and 4.8; parity OP-033, OP-034, PL-018, PL-019, PL-A08),
// taken only by the copies' process (worker/copias.ts), one at a time. Data only: read by the generator of
// ops.job_kinds. Their schedules start off and at an hour of no use (migration 0121): the copies' process turns them on
// when it starts (worker.copias_started).
import type { KindDeclaration } from "../../../infra/worker/types.ts";

export const kinds: readonly KindDeclaration[] = [
  {
    // The nightly pg_dump, encrypted to two public keys before it touches a disk, one object a night in the bucket
    // outside the vendor, 30 nights kept. A long lease (a dump of the whole database), one more try half an hour later.
    kind: "ops.dump",
    lane: "copias",
    trigger: "P",
    leaseSeconds: 3600,
    maxAttempts: 2,
    backoffSeconds: [1800],
    every: "1 day",
  },
  {
    // The nightly copy of the firms' files outside the vendor, each encrypted like the dump, and the copies of the files
    // that left removed there (an erasure reaches the copy). A run that passes its time goes on in the next.
    kind: "ops.files_sync",
    lane: "copias",
    trigger: "P",
    leaseSeconds: 3600,
    maxAttempts: 2,
    backoffSeconds: [1800],
    every: "1 day",
  },
  {
    // The monthly drill: the latest dump restored in a Postgres of its own, the erasures since it replayed, two firms'
    // isolation checked, the result recorded and alerted, the copy destroyed. Never tried again by itself: a drill that
    // failed is the operator's to read.
    kind: "ops.restore_drill",
    lane: "copias",
    trigger: "P",
    leaseSeconds: 3600,
    maxAttempts: 1,
    backoffSeconds: [3600],
    every: "1 month",
  },
  {
    // One erasure appended to the log outside, keyed by its line (ops.erasure_lines), enqueued in the erasure's own
    // transaction. Its hourly net finds a line that lost its job.
    kind: "ops.erasure_log",
    lane: "copias",
    trigger: "E",
    reconciler: "worker.reconcile_erasure_log",
    leaseSeconds: 120,
    maxAttempts: 8,
    backoffSeconds: [60, 300, 900, 3600],
  },
  {
    // The project's metrics every ten minutes (the swap, the memory, the connections, the clients waiting for the
    // pool), with the project's secret key, which only the copies' process holds; each past its line is an alert.
    kind: "ops.metrics_read",
    lane: "copias",
    trigger: "P",
    leaseSeconds: 60,
    maxAttempts: 2,
    backoffSeconds: [120],
    every: "10 minutes",
  },
];
