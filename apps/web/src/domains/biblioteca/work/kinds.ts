// The library's kinds of work (docs/PLANO.md 4.5, line 97, template-imports; parity IA-055). Data only: read by the
// generator of ops.job_kinds. A person saving what OneJur prepared is a command of theirs, never a job.
import type { KindDeclaration } from "../../../infra/worker/types.ts";

export const kinds: readonly KindDeclaration[] = [
  {
    // The text of a document a firm sent to become a model: a Word document read word for word by the app, a PDF
    // transcribed by the AI; the file forgotten once read; then the marking enqueued. Keyed by the request.
    kind: "docs.model_import_transcribe",
    lane: "ai-background",
    trigger: "E",
    reconciler: "worker.reconcile_model_import",
    leaseSeconds: 300,
    maxAttempts: 3,
    backoffSeconds: [30, 300],
  },
  {
    // The marking of a request (the AI says what the document is, what it lacks, what only the firm knows and which
    // paragraphs change), read by the rule @onejur/rules/modelo-de-documento, while the person waits with the panel
    // open. Enqueued by the reading and by each round of answers. Keyed by the request.
    kind: "docs.model_import_mark",
    lane: "ai-interactive",
    trigger: "E",
    reconciler: "worker.reconcile_model_import",
    leaseSeconds: 300,
    maxAttempts: 3,
    backoffSeconds: [15, 120],
  },
  {
    // A request is forgotten 7 days after it was made, with its file; the model it saved stays. Keyed by the request.
    kind: "docs.model_import_expire",
    lane: "maintenance",
    trigger: "I",
    reconciler: "worker.reconcile_model_import_expire",
    leaseSeconds: 30,
    maxAttempts: 3,
    backoffSeconds: [60, 300],
  },
];
