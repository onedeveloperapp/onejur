// The AI layer's own kinds of work (docs/PLANO.md 4.5, lines 2 and 3; parity IA-008, IA-009). Data only: read by the
// generator of ops.job_kinds. The runs themselves happen inside the kinds of each domain, on the AI lanes; a run left
// open by a job closes when the job's lease ends (private.job_retry_or_kill), with no sweep of its own.
import type { KindDeclaration } from "../../../infra/worker/types.ts";

export const kinds: readonly KindDeclaration[] = [
  {
    // The platform's account at a provider, asked again while the provider is down: enqueued by the run the account
    // refused, five minutes on, and again while it stays down; the smallest call, with nothing of a firm in it.
    kind: "ai.provider_check",
    lane: "maintenance",
    trigger: "E",
    reconciler: "worker.reconcile_ai_provider_check",
    leaseSeconds: 60,
    maxAttempts: 3,
    backoffSeconds: [60, 300],
  },
  {
    // The answers a run keeps past their time leave it (D10: 30 days); the domain's row is where they live.
    kind: "ai.output_retention",
    lane: "maintenance",
    trigger: "P",
    leaseSeconds: 300,
    maxAttempts: 3,
    backoffSeconds: [600, 3600],
    every: "1 day",
  },
  {
    // The lines of a firm that used 80% of the AI its plan includes leave once the month turns or the share falls; a
    // line opens in the step that sums a run's cost (D7, parity IA-072).
    kind: "ai.quota_lines",
    lane: "maintenance",
    trigger: "P",
    leaseSeconds: 120,
    maxAttempts: 3,
    backoffSeconds: [600, 3600],
    every: "1 hour",
  },
  {
    // The executor's check the operator asked for in a firm (IA-011): the task plataforma.verificacao by the whole
    // path, with a fixed phrase and nothing of a client, on the interactive lane; the row of ai.checks is the truth.
    kind: "ai.check",
    lane: "ai-interactive",
    trigger: "E",
    reconciler: "worker.reconcile_ai_check",
    leaseSeconds: 120,
    maxAttempts: 2,
    backoffSeconds: [60],
  },
  {
    // A document a person sent to start a registration, read while they wait (IA-064): the task of its kind, with the
    // file attached; the reading rule of @onejur/rules keeps what passes the form's checks in ai.document_reads. A
    // file still being measured defers the job a few seconds. Keyed by the reading.
    kind: "ai.document_read",
    lane: "ai-interactive",
    trigger: "E",
    reconciler: "worker.reconcile_document_read",
    leaseSeconds: 120,
    maxAttempts: 3,
    backoffSeconds: [5, 30],
  },
];
