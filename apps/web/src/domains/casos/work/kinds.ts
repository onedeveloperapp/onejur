// The cases' kinds of work (docs/PLANO.md 4.5). Data only: read by the generator of ops.job_kinds.
import type { KindDeclaration } from "../../../infra/worker/types.ts";

export const kinds: readonly KindDeclaration[] = [
  {
    // The state of a case computed again (docs/PLANO.md 4.2, E6; parity CA-015 to CA-018): the facts read, the rule of
    // the case run (caso-v1, packages/rules) and what it decided stored with the facts' revision. Enqueued by the
    // command that moved a fact (E); the hourly net asks again every case with no state, one whose facts moved after
    // its state and one whose state changes with time. Keyed by the case.
    kind: "cases.state",
    lane: "core",
    trigger: "E",
    reconciler: "worker.reconcile_case_state",
    leaseSeconds: 30,
    maxAttempts: 5,
    backoffSeconds: [10, 60, 300],
  },
  {
    // OneJur's check of a document of a case (parity CA-040): the file attached to the task caso.documento.conferencia,
    // its answer read by the rule (@onejur/rules/conferencia), and the suggestion acting alone where the firm lets it
    // (document_check) or waiting for a person. Enqueued when the client finishes sending (E); a file still being
    // measured defers it a few seconds; the hourly net asks again every document being checked with no job.
    kind: "docs.check_document",
    lane: "ai-interactive",
    trigger: "E",
    reconciler: "worker.reconcile_case_document_check",
    leaseSeconds: 120,
    maxAttempts: 3,
    backoffSeconds: [10, 60],
  },
  {
    // A check that waited for a person, decided where the AI's answers are decided (the task's on_decided): its
    // decision acts on the document if it still waits; the hourly net asks again every approved one whose document still
    // waits. Keyed by the approval.
    kind: "docs.check_decided",
    lane: "core",
    trigger: "E",
    reconciler: "worker.reconcile_case_document_decided",
    leaseSeconds: 30,
    maxAttempts: 5,
    backoffSeconds: [10, 60, 300],
  },
];
