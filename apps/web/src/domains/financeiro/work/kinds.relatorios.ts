// The kinds of work of the books' part "relatorios" (docs/PLANO.md 4.5, F10). Data only: joined by kinds.ts.
import type { KindDeclaration } from "../../../infra/worker/types.ts";

export const kinds: readonly KindDeclaration[] = [
  {
    // OneJur closes the month before on the 25th at 9h of Brasília (FI-072; the rule fechamento-do-mes-v1), for every
    // firm whose list is green and whose month nobody closed or reopened. Monthly; migration 0126 sets its first run
    // on the 25th and each run sets the next on the 25th again, so a late run never moves the day.
    kind: "fin.close_months",
    lane: "maintenance",
    trigger: "P",
    leaseSeconds: 300,
    maxAttempts: 3,
    backoffSeconds: [600, 3600],
    every: "1 month",
  },
  {
    // The books' nightly check (rule 11): every account's state written again and what drifted counted and alerted;
    // every person's client state written again (FI-082), since a bill becomes late with the day alone.
    kind: "fin.reconcile",
    lane: "maintenance",
    trigger: "P",
    leaseSeconds: 600,
    maxAttempts: 3,
    backoffSeconds: [600, 3600],
    every: "1 day",
  },
  {
    // The package of a month to the firm's accountant by e-mail (FI-075), keyed by its notice: reserve, then send,
    // once, through the platform's e-mail adapter; the worker writes the same workbook as the download and keeps no
    // copy. Its tries span about ten minutes, inside the half hour after which a send left sending is unconfirmed.
    kind: "fin.accountant_package",
    lane: "send",
    trigger: "E",
    reconciler: "worker.reconcile_accountant_package",
    leaseSeconds: 60,
    maxAttempts: 5,
    backoffSeconds: [20, 60, 180, 300],
  },
];
