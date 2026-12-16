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
  {
    // The Remarketing looks at a card again (parity MK-015, MK-016, MK-018): the rule remarketing-v1 says where it
    // stands, the card OneJur lost for the silence is lost with the stage's reason, and the state is stored on the card
    // with the instant it changes by itself, which the next message (mkt.followup_send) or this job wakes at. Enqueued
    // by each event of the card or its conversation (E: a message, a person who took it, a move, a rule saved, a stop),
    // and at the instant of the loss (I); the net asks again a card due for a minute or waiting to be lost with no job.
    // Keyed by the card.
    kind: "mkt.followup_settle",
    lane: "core",
    trigger: "I",
    reconciler: "worker.reconcile_followup_settle",
    leaseSeconds: 30,
    maxAttempts: 5,
    backoffSeconds: [10, 60, 300],
  },
  {
    // A message of remarketing goes (parity MK-015): at the instant the card stored, OneJur writes it from the
    // conversation in the voice of the firm's attendant (atendimento.retomada), checked before it goes, else its own
    // words; the database writes each step of each silence once and the outbox sends it. Enqueued by the store at that
    // instant (I); the net gives a job to a waiting card with none. Keyed by the card.
    kind: "mkt.followup_send",
    lane: "ai-background",
    trigger: "I",
    reconciler: "worker.reconcile_followup_send",
    leaseSeconds: 120,
    maxAttempts: 3,
    backoffSeconds: [60, 300],
  },
  {
    // OneJur proposes the channel of a cost of marketing (parity MK-037; marketing.canal_custo): the channel a person
    // gave before to the same payee, the vendors' list, or the AI reading who charged and the description, three
    // readings at most, then a person chooses, told why. In the batch lane, where nobody waits. Enqueued by the command
    // of the books that writes the cost, at the end of its transaction (E), and by a reading that gave nothing, ten
    // minutes later; the hourly net asks again a cost with no proposal and no job, never asked or asked a day ago.
    // Keyed by the cost ("bill:<id>" or "entry:<id>").
    kind: "mkt.cost_channel_propose",
    lane: "ai-batch",
    trigger: "E",
    reconciler: "worker.reconcile_cost_channel_propose",
    leaseSeconds: 120,
    maxAttempts: 3,
    backoffSeconds: [60, 600],
  },
];
