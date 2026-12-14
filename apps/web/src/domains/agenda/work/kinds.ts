// The Agenda's kinds of work (docs/PLANO.md 4.5, line 1). Data only: read by the generator of ops.job_kinds.
import type { KindDeclaration } from "../../../infra/worker/types.ts";

export const kinds: readonly KindDeclaration[] = [
  {
    // The e-mail of the morning (parity TR-044): from seven o'clock of a business morning of Brasília to noon, each
    // person who did not stop it has their day's turn reserved once (ops.outbound_notices, key person and day), with
    // the e-mail queued on ops.email_send when there is something to say; past noon, whoever was not served that day is
    // recorded as skipped, never sent out of its hour. Periodic, every quarter of an hour, so a late or stopped worker
    // still serves the window when it comes back; outside the window a run asks nothing.
    kind: "work.morning_email",
    lane: "send",
    trigger: "P",
    leaseSeconds: 600,
    maxAttempts: 3,
    backoffSeconds: [120, 300],
    every: "15 minutes",
  },
];
