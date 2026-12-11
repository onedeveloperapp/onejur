// The platform's own kinds of work (docs/PLANO.md 4.5). Data only: read by the generator of ops.job_kinds.
import type { KindDeclaration } from "../../../infra/worker/types.ts";

export const kinds: readonly KindDeclaration[] = [
  {
    // The worker proves it is alive and reaches the database on its own schedule, beside the tick's beat.
    kind: "ops.health_probe",
    lane: "maintenance",
    trigger: "P",
    leaseSeconds: 30,
    maxAttempts: 3,
    backoffSeconds: [30, 120],
    every: "10 minutes",
  },
  {
    // The hourly net of the kinds by event: the schedule's run enqueues one per kind that names a reconciler (keyed by
    // that kind), and each runs its set query in the transaction that ends it (worker.reconcile).
    kind: "ops.reconcile",
    lane: "maintenance",
    trigger: "P",
    leaseSeconds: 120,
    maxAttempts: 3,
    backoffSeconds: [300, 900],
    every: "1 hour",
  },
  {
    // The hourly check of what waits for a person: the schedule's run enqueues one per kind of attention that names a
    // predicate (keyed by that kind), and each corrects its rows for every firm in one statement
    // (worker.attention_reconcile).
    kind: "ops.attention_reconcile",
    lane: "maintenance",
    trigger: "P",
    leaseSeconds: 120,
    maxAttempts: 3,
    backoffSeconds: [300, 900],
    every: "1 hour",
  },
  {
    // The months of the partitioned tables (ref.partitions): the next ones made, the ones past their keep dropped
    // whole. Daily; three months ahead exist, so a long stop of the worker never leaves a row without its month.
    kind: "ops.partitions",
    lane: "maintenance",
    trigger: "P",
    leaseSeconds: 60,
    maxAttempts: 5,
    backoffSeconds: [300, 1800, 7200],
    every: "1 day",
  },
  {
    // The platform's usage events folded into the day's summary (parity OP-035): the last days counted again, so a
    // run late or twice changes nothing.
    kind: "analytics.usage_rollup",
    lane: "maintenance",
    trigger: "P",
    leaseSeconds: 120,
    maxAttempts: 5,
    backoffSeconds: [300, 1800, 7200],
    every: "1 day",
  },
  {
    // One e-mail of a reserved notice (ops.outbound_notices), keyed by the notice. Its tries span about ten minutes,
    // well inside the half hour after which a send left in 'sending' is unconfirmed; the lease is longer than the
    // provider's timeout.
    kind: "ops.email_send",
    lane: "send",
    trigger: "E",
    reconciler: "worker.reconcile_email_send",
    leaseSeconds: 45,
    maxAttempts: 5,
    backoffSeconds: [20, 60, 180, 300],
  },
  {
    // Bytes no row keeps any more (a rejected file, an expired reservation, a file taken back), keyed by bucket and
    // path. The database says first which paths no reserved or stored row names; only those are removed. Its hourly net
    // is the one for orphan bytes (parity CA-056).
    kind: "ops.storage_remove",
    lane: "maintenance",
    trigger: "E",
    reconciler: "worker.reconcile_storage_remove",
    leaseSeconds: 60,
    maxAttempts: 6,
    backoffSeconds: [60, 300, 900, 3600],
  },
  {
    // What OneJur keeps past its term leaves (parity OP-042): the schedule's run enqueues one per class of
    // ops.retention_policies that has a term (keyed by the class), and each erases what is older in the transaction
    // that ends it (worker.retention).
    kind: "ops.retention",
    lane: "maintenance",
    trigger: "P",
    leaseSeconds: 300,
    maxAttempts: 3,
    backoffSeconds: [600, 3600],
    every: "1 day",
  },
];
