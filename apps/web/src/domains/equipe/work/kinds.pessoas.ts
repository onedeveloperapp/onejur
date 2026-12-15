// The kinds of work of the team's part "pessoas" (docs/PLANO.md 4.5, F11). Data only: joined by kinds.ts.
import type { KindDeclaration } from "../../../infra/worker/types.ts";

export const kinds: readonly KindDeclaration[] = [
  {
    // The day of a person's exit came (I: the start of work.team_people.left_on in Brasília, enqueued by api.team_exit;
    // parity TR-063, sweep 96): OneJur ends the account's access to the firm by itself, never the titular's. Keyed by
    // the person of the Time.
    kind: "work.end_access",
    lane: "core",
    trigger: "I",
    reconciler: "worker.reconcile_end_access",
    leaseSeconds: 30,
    maxAttempts: 5,
    backoffSeconds: [60, 300, 900],
  },
];
