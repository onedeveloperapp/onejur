// The kinds of work of the books' part "contas" (docs/PLANO.md 4.5, F10). Data only: joined by kinds.ts.
import type { KindDeclaration } from "../../../infra/worker/types.ts";

export const kinds: readonly KindDeclaration[] = [
  {
    // A bill's reminders of payment at its stored instant (I: fin.bills.remind_next_at, written by whatever changes
    // what the rule reads, and by the rule itself; the trigger on fin.bills enqueues the job): the rule cobranca-v1
    // says the step owed now and the day of the next; the database keeps each step once (ops.outbound_notices),
    // checks what only it knows, holds a message for the hours and the day's ceiling of the notices and writes it to
    // the outbox. Keyed by the bill.
    kind: "fin.bill_reminder",
    lane: "send",
    trigger: "I",
    reconciler: "worker.reconcile_bill_reminder",
    leaseSeconds: 60,
    maxAttempts: 5,
    backoffSeconds: [60, 300, 900],
  },
  {
    // OneJur's series of the bills it sees every month (FI-030; the rule serie-v1): once a day, for every firm with its
    // books open, what repeated in the last whole months becomes a series, and each active series writes its next bill.
    kind: "fin.series",
    lane: "maintenance",
    trigger: "P",
    leaseSeconds: 600,
    maxAttempts: 3,
    backoffSeconds: [600, 3600],
    every: "1 day",
  },
];
