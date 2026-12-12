// The attendance's kinds of work (docs/PLANO.md 4.5). Data only: read by the generator of ops.job_kinds.
import type { KindDeclaration } from "../../../infra/worker/types.ts";

export const kinds: readonly KindDeclaration[] = [
  {
    // A message of the outbox sent through its number's provider (parity AT-013): claimed once from queued to sending,
    // so a try that died after the vendor took it is unconfirmed, never sent twice. Keyed by the message.
    kind: "msg.send",
    lane: "send",
    trigger: "E",
    reconciler: "worker.reconcile_message_send",
    leaseSeconds: 45,
    maxAttempts: 5,
    backoffSeconds: [20, 60, 180, 300],
  },
];
