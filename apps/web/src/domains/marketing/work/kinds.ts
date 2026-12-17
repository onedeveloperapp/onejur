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
  {
    // The Conteúdo plans a firm's weeks (parity MK-040, MK-041): the week's readings of its areas opened (each to
    // mkt.topics_read), and the rule conteudo-v1 puts the most asked ideas in the free days of the next two weeks, as
    // many as the firm publishes, each with its pauta owed (mkt.content_write). At the instant the firm stores
    // (mkt.settings.plan_at: the next day at six in Brasília, or now when its settings are saved, an area was read or a
    // day was freed); the net gives a job to a firm due with none. Keyed by the firm.
    kind: "mkt.content_plan",
    lane: "core",
    trigger: "I",
    reconciler: "worker.reconcile_content_plan",
    leaseSeconds: 60,
    maxAttempts: 5,
    backoffSeconds: [10, 60, 300],
  },
  {
    // The week's reading of an area's questions (parity MK-040; conteudo.temas): the inbound texts of the 30 days and
    // the doubts its script answers, identifiers masked, become the subjects asked; an area with nothing to read is
    // recorded with no AI. In the batch lane, where nobody waits. Enqueued by the plan that opens the reading (E); the
    // hourly net asks again a reading due with no job, or held a day ago. Keyed by the reading.
    kind: "mkt.topics_read",
    lane: "ai-batch",
    trigger: "E",
    reconciler: "worker.reconcile_topics_read",
    leaseSeconds: 180,
    maxAttempts: 3,
    backoffSeconds: [600, 600],
  },
  {
    // OneJur writes a piece's pauta (parity MK-042 to MK-044; conteudo.pauta, conteudo.leitura_oab): in the firm's
    // voice, checked by the OAB's rule and rewritten where it finds something (twice at most), measured against the art
    // and shortened where a slide would not fit (twice at most), then read by the AI, which only points. In the batch
    // lane: the week's writing, where nobody waits. Enqueued by the plan (E); the hourly net asks again a piece owed
    // with no job, six hours after a writing that failed. Keyed by the piece.
    kind: "mkt.content_write",
    lane: "ai-batch",
    trigger: "E",
    reconciler: "worker.reconcile_content_write",
    leaseSeconds: 300,
    maxAttempts: 3,
    backoffSeconds: [600, 600],
  },
  {
    // The same writing for a change a person asked (parity MK-045), in the background lane, where the person waits for
    // it. Enqueued by the command that asked it (E); the hourly net as the writing's. Keyed by the piece.
    kind: "mkt.content_rewrite",
    lane: "ai-background",
    trigger: "E",
    reconciler: "worker.reconcile_content_rewrite",
    leaseSeconds: 300,
    maxAttempts: 3,
    backoffSeconds: [600, 600],
  },
  {
    // A written piece's day is five days away (parity MK-041): OneJur asks its art (mkt.art_draw), which takes it to the
    // lawyer once drawn. At the instant the writing stored (I: the day minus five, at six in Brasília); the net gives a
    // job to a piece due with none. Keyed by the piece.
    kind: "mkt.art_ask",
    lane: "core",
    trigger: "I",
    reconciler: "worker.reconcile_art_ask",
    leaseSeconds: 30,
    maxAttempts: 5,
    backoffSeconds: [10, 60, 300],
  },
  {
    // A piece's art drawn in the firm's brand (parity MK-050 to MK-052): its slides checked by the OAB's rule, laid out
    // and painted in OneJur's own browser beside the worker (the service render, never the court's), each the JPEG a
    // feed takes, a carousel also as its PDF and ZIP, kept as the firm's files; what did not fit goes back to OneJur to
    // shorten. In the render lane, one at a time, woken by the database when the art is asked (E). Keyed by the
    // version: never two drawings of it. Three tries of ten minutes at most, the last recording why it failed.
    kind: "mkt.art_draw",
    lane: "render",
    trigger: "E",
    reconciler: "worker.reconcile_art_draw",
    leaseSeconds: 600,
    maxAttempts: 3,
    backoffSeconds: [60, 300],
  },
  {
    // An art asked and not drawn in 48 hours (parity MK-041): given up as failed, and the piece goes to the lawyer with
    // its texts. At the instant it was asked plus the platform's hours (I); the net gives a job to an art asked with
    // none. Keyed by the version.
    kind: "mkt.art_timeout",
    lane: "core",
    trigger: "I",
    reconciler: "worker.reconcile_art_timeout",
    leaseSeconds: 30,
    maxAttempts: 5,
    backoffSeconds: [60, 300, 900],
  },
];
