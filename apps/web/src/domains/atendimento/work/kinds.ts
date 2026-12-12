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
  {
    // OneJur's turn in a conversation it holds (parity AT-019 to AT-021, AT-027): a few seconds after the person writes,
    // so the messages sent one after the other are read together; one call of the AI, then what it decided applied in
    // one transaction. Keyed by the conversation.
    kind: "msg.turn",
    lane: "ai-interactive",
    trigger: "E",
    reconciler: "worker.reconcile_turn",
    leaseSeconds: 120,
    maxAttempts: 3,
    backoffSeconds: [15, 60],
  },
  {
    // The process notices of a case to its clients (parity AT-058; D55): woken by the facts of the case (a document
    // refused or the last one received, the account's questions) and at the moment the next one comes due (a refused
    // document's second word, the opening of the hours, the daily ceiling); written to the outbox in one transaction,
    // each reserved once per person, kind and occurrence. Keyed by the case.
    kind: "msg.client_notice",
    lane: "send",
    trigger: "E",
    reconciler: "worker.reconcile_client_notice",
    leaseSeconds: 60,
    maxAttempts: 5,
    backoffSeconds: [30, 120, 300, 900],
  },
];
