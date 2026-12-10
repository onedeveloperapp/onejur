// The identity's kinds of work (docs/PLANO.md 4.5). Data only: read by the generator of ops.job_kinds.
import type { KindDeclaration } from "../../../infra/worker/types.ts";

export const kinds: readonly KindDeclaration[] = [
  {
    // The support's access reached its end with nobody ending it (I: core.support_authorizations.ends_at, written
    // with the authorization): close the row, so the card open on a screen moves. Keyed by the authorization.
    kind: "core.support_access_lapse",
    lane: "maintenance",
    trigger: "I",
    reconciler: "worker.reconcile_support_access_lapse",
    leaseSeconds: 30,
    maxAttempts: 5,
    backoffSeconds: [60, 300, 900],
  },
  {
    // A support visit reached its minutes (I: ops.support_visits.ends_at, written with the visit): close the row, so
    // the firm's list of visits moves. Keyed by the visit.
    kind: "ops.support_visit_lapse",
    lane: "maintenance",
    trigger: "I",
    reconciler: "worker.reconcile_support_visit_lapse",
    leaseSeconds: 30,
    maxAttempts: 5,
    backoffSeconds: [60, 300, 900],
  },
];
