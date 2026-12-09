// The platform's own kinds of work (docs/PLANO.md 4.5). Data only: read by the generator of ops.job_kinds.
import type { KindDeclaration } from "../../../infra/worker/types.ts";

export const kinds: readonly KindDeclaration[] = [
  {
    // The worker proves it is alive and reaches the database on its own schedule, beside the tick's beat.
    kind: "ops.health_probe",
    lane: "maintenance",
    trigger: "P",
    leaseSeconds: 30,
    maxAttempts: 3,
    backoffSeconds: [30, 120],
    every: "10 minutes",
  },
  {
    // One e-mail of a reserved notice (ops.outbound_notices), keyed by the notice. Its tries span about ten minutes,
    // well inside the half hour after which a send left in 'sending' is unconfirmed; the lease is longer than the
    // provider's timeout.
    kind: "ops.email_send",
    lane: "send",
    trigger: "E",
    leaseSeconds: 45,
    maxAttempts: 5,
    backoffSeconds: [20, 60, 180, 300],
  },
  {
    // Bytes no row keeps any more (a rejected file, an expired reservation, a file taken back), keyed by bucket and
    // path. The database says first which paths no reserved or stored row names; only those are removed.
    kind: "ops.storage_remove",
    lane: "maintenance",
    trigger: "E",
    leaseSeconds: 60,
    maxAttempts: 6,
    backoffSeconds: [60, 300, 900, 3600],
  },
];
