// The kinds of work of marketing (docs/PLANO.md 4.5, F12). Data only: read by the generator of ops.job_kinds.
import type { KindDeclaration } from "../../../infra/worker/types.ts";

export const kinds: readonly KindDeclaration[] = [
  {
    // The Funil follows a conversation into its card (parity MK-001, MK-003, MK-006, MK-009): the rule funil-v1 reads
    // what the conversation records (the subject's area, its triage, who holds it, the case opened) and the card opens,
    // moves forward or ends. Enqueued by each event of the conversation that the funnel reads (E: OneJur's turn, a
    // message of the person, a person of the firm who took it, a case opened); the hourly net asks again a
    // conversation still due a minute later. Keyed by the conversation.
    kind: "mkt.funnel_follow",
    lane: "core",
    trigger: "E",
    reconciler: "worker.reconcile_funnel_follow",
    leaseSeconds: 60,
    maxAttempts: 5,
    backoffSeconds: [10, 60, 300],
  },
  {
    // The reading of a card's conversation with the firm's own stages ahead of it (parity MK-003; atendimento.funil):
    // a stage the conversation shows, with its excerpt, moves the card, or waits as a suggestion where the firm wants a
    // person to decide. Enqueued by the follow when the person wrote after the last reading (E), twenty seconds later
    // so a burst of messages is read once; the hourly net asks again a card whose person wrote and was not read.
    // Keyed by the card.
    kind: "mkt.funnel_read",
    lane: "ai-background",
    trigger: "E",
    reconciler: "worker.reconcile_funnel_read",
    leaseSeconds: 120,
    maxAttempts: 3,
    backoffSeconds: [60, 600],
  },
];
