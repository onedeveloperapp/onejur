// The kinds of work of the firm's management (docs/PLANO.md 4.5, F11). Data only: read by the generator of
// ops.job_kinds.
import type { KindDeclaration } from "../../../infra/worker/types.ts";

export const kinds: readonly KindDeclaration[] = [
  {
    // When a case closed (parity CA-012, TR-056): the rule fechamento-v1 over the case's facts (the first paper its
    // client signed, its essential documents accepted), stored with the rule's version and the revision of the facts
    // it read (cases.closings); a case closes once. Due for a case with a paper signed and no closing kept whose facts
    // moved since it was last computed: the hourly net asks the cases again (worker.reconcile_closings), and a command
    // that signs a paper or accepts a document may enqueue it with the case as its key.
    kind: "work.closing",
    lane: "core",
    trigger: "E",
    reconciler: "worker.reconcile_closings",
    leaseSeconds: 30,
    maxAttempts: 5,
    backoffSeconds: [10, 60, 300],
  },
  {
    // The weekly summary (parity TR-080; docs/PLANO.md 4.5, line 101): from seven o'clock of a Monday morning of
    // Brasília to noon, each person who decides for the firm and did not stop it has the week's turn reserved once
    // (ops.outbound_notices, key person and week), with the e-mail queued on ops.email_send when the week has
    // something to say; an empty week is kept as skipped. Past noon, whoever was not served that Monday is recorded as
    // skipped, never sent out of its hour. Periodic, every quarter of an hour, so a late or stopped worker still serves
    // the window when it comes back; outside a Monday's window a run asks nothing.
    kind: "work.weekly_digest",
    lane: "send",
    trigger: "P",
    leaseSeconds: 600,
    maxAttempts: 3,
    backoffSeconds: [120, 300],
    every: "15 minutes",
  },
];
