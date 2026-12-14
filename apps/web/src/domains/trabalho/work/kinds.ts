// The kinds of work of the firm's day (docs/PLANO.md 4.5; F7). Data only: read by the generator of ops.job_kinds.
import type { KindDeclaration } from "../../../infra/worker/types.ts";

export const kinds: readonly KindDeclaration[] = [
  {
    // The night's summary a person asked on the Hoje (parity TR-002): the numbers counted by the system and the AI's
    // paragraphs around them (inicio.resumo_noite), while the person waits. Enqueued by the asking (E); the hourly net
    // asks again one asked minutes ago with no job.
    kind: "work.night_summary",
    lane: "ai-interactive",
    trigger: "E",
    reconciler: "worker.reconcile_night_summary",
    leaseSeconds: 120,
    maxAttempts: 2,
    backoffSeconds: [10],
  },
  {
    // The month's summary of what OneJur did (parity TR-049): the current and the previous month counted again from
    // the ledger every hour, so the page and the Hoje read the same count, and an act undone leaves it.
    kind: "ops.work_rollup",
    lane: "maintenance",
    trigger: "P",
    every: "1 hour",
    leaseSeconds: 120,
    maxAttempts: 3,
    backoffSeconds: [300, 1800],
  },
];
