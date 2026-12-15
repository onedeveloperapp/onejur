// The kinds of work of the books' part "extrato" (docs/PLANO.md 4.5, F10; FI-016, FI-017, FI-019). Data only: joined
// by kinds.ts.
import type { KindDeclaration } from "../../../infra/worker/types.ts";

export const kinds: readonly KindDeclaration[] = [
  {
    // The rule conciliacao-v1 over a statement's lines (FI-017), on the lane that only touches the database. Enqueued by
    // the finish of an import and by the PDF's reading, in their transaction, and when a person keeps a rule of the
    // firm (E); the hourly net asks again a statement done whose decision never ran. Keyed by the statement.
    kind: "fin.decide_lines",
    lane: "core",
    trigger: "E",
    reconciler: "worker.reconcile_decide_lines",
    leaseSeconds: 60,
    maxAttempts: 5,
    backoffSeconds: [10, 60, 300],
  },
  {
    // The AI's reading of the lines no rule decided (FI-019; financeiro.extrato.categorizacao), a few dozen at a time,
    // each line asked once, one statement per firm at a time. Enqueued by the rule's decision when lines are left, and
    // by itself while some were never asked (E); the hourly net asks again a decided statement with lines never asked.
    kind: "fin.categorize_lines",
    lane: "ai-background",
    trigger: "E",
    reconciler: "worker.reconcile_categorize_lines",
    leaseSeconds: 180,
    maxAttempts: 3,
    backoffSeconds: [60, 600],
    perFirmCap: 1,
  },
  {
    // A statement or a card bill sent as a PDF, read by the AI (FI-016; financeiro.extrato.pdf) and kept only when it
    // adds up to what it prints. Enqueued when the statement begins (E); the hourly net asks again one still being read
    // with no job. A file still being measured waits a few seconds. Keyed by the statement.
    kind: "fin.read_statement_pdf",
    lane: "ai-background",
    trigger: "E",
    reconciler: "worker.reconcile_read_statement_pdf",
    leaseSeconds: 420,
    maxAttempts: 3,
    backoffSeconds: [60, 600],
    perFirmCap: 1,
  },
];
