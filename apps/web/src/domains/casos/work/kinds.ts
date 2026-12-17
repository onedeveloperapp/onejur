// The cases' kinds of work (docs/PLANO.md 4.5). Data only: read by the generator of ops.job_kinds.
import type { KindDeclaration } from "../../../infra/worker/types.ts";

export const kinds: readonly KindDeclaration[] = [
  {
    // The state of a case computed again (docs/PLANO.md 4.2, E6; parity CA-015 to CA-018): the facts read, the rule of
    // the case run (caso-v1, packages/rules) and what it decided stored with the facts' revision. Enqueued by the
    // command that moved a fact (E); the hourly net asks again every case with no state, one whose facts moved after
    // its state and one whose state changes with time. Keyed by the case.
    kind: "cases.state",
    lane: "core",
    trigger: "E",
    reconciler: "worker.reconcile_case_state",
    leaseSeconds: 30,
    maxAttempts: 5,
    backoffSeconds: [10, 60, 300],
  },
  {
    // What a client answered about the e-mail and the mobile a court's screen asks of a claimant (parity TB-081), read
    // by the rule (contato-v1) into the person's record where it had nothing. Enqueued by the answer (E); the hourly
    // net reads every such answer not read yet. Keyed by the answer.
    kind: "cases.contact_read",
    lane: "core",
    trigger: "E",
    reconciler: "worker.reconcile_contact_read",
    leaseSeconds: 30,
    maxAttempts: 3,
    backoffSeconds: [10, 60],
  },
  {
    // OneJur's check of a document of a case (parity CA-040): the file attached to the task caso.documento.conferencia,
    // its answer read by the rule (@onejur/rules/conferencia), and the suggestion acting alone where the firm lets it
    // (document_check) or waiting for a person. Enqueued when the client finishes sending (E); a file still being
    // measured defers it a few seconds; the hourly net asks again every document being checked with no job.
    kind: "docs.check_document",
    lane: "ai-interactive",
    trigger: "E",
    reconciler: "worker.reconcile_case_document_check",
    leaseSeconds: 120,
    maxAttempts: 3,
    backoffSeconds: [10, 60],
  },
  {
    // A check that waited for a person, decided where the AI's answers are decided (the task's on_decided): its
    // decision acts on the document if it still waits; the hourly net asks again every approved one whose document still
    // waits. Keyed by the approval.
    kind: "docs.check_decided",
    lane: "core",
    trigger: "E",
    reconciler: "worker.reconcile_case_document_decided",
    leaseSeconds: 30,
    maxAttempts: 5,
    backoffSeconds: [10, 60, 300],
  },
  {
    // What a case's facts make due (docs/PLANO.md 4.5, case-advance; parity CA-047, CA-048): once the client's
    // essential documents are all accepted, a power of attorney for each claimant, and a paper that waited for a fact
    // tried again once the record has it (worker.case_advance). Enqueued when a need moves (E); the hourly net asks
    // again every case left behind. Keyed by the case.
    kind: "cases.advance",
    lane: "core",
    trigger: "E",
    reconciler: "worker.reconcile_case_advance",
    leaseSeconds: 30,
    maxAttempts: 5,
    backoffSeconds: [10, 60, 300],
  },
  {
    // A paper of a case issued on the firm's paper (parity CA-047, CA-058): the platform's model filled by the rule
    // (@onejur/rules/papeis), or what the record lacks said; written on the firm's letterhead (a blank sheet until it
    // has one), stamped with its public code on every page, stored, and its version recorded. Keyed by the paper; the
    // hourly net asks again every paper being issued with no job.
    kind: "docs.papers_issue",
    lane: "render",
    trigger: "E",
    reconciler: "worker.reconcile_paper_issue",
    leaseSeconds: 120,
    maxAttempts: 3,
    backoffSeconds: [30, 120],
  },
  {
    // A paper sent to be signed (parity CA-049): the envelope reserved first (claim, then send), its PDF and signers
    // sent to the firm's signature account (ZapSign, D4Sign, or the stand-in), each signer's address kept. No answer
    // leaves it uncertain, never opened again by itself; a refusal fails it with its code; the account's limit of
    // calls waits. Keyed by the envelope; the hourly net asks again every envelope reserved with no job.
    kind: "docs.signature_open",
    lane: "external",
    trigger: "E",
    reconciler: "worker.reconcile_signature_open",
    leaseSeconds: 120,
    maxAttempts: 5,
    backoffSeconds: [30, 300, 1800],
  },
  {
    // An open envelope read again at its provider (parity CA-049, CA-050, CA-054): by its webhook, a person's ask, or
    // the hourly net (every 6 hours at ZapSign and the stand-in, once a day at D4Sign); signed, its PDF is kept with
    // its hash and the case takes its next step in the same transaction. Keyed by the envelope.
    kind: "docs.signature_sync",
    lane: "external",
    trigger: "E",
    reconciler: "worker.reconcile_signature_sync",
    leaseSeconds: 120,
    maxAttempts: 5,
    backoffSeconds: [60, 600, 3600],
  },
  {
    // A cancelled envelope told to its provider (parity CA-049), so its addresses stop working there. Keyed by the
    // envelope; the hourly net asks again every cancelled one not told.
    kind: "docs.signature_cancel",
    lane: "external",
    trigger: "E",
    reconciler: "worker.reconcile_signature_cancel",
    leaseSeconds: 60,
    maxAttempts: 5,
    backoffSeconds: [60, 600, 3600],
  },
  {
    // A batch of an import whose cases were never opened, its days ended (I: ops.import_batches.expires_at, written
    // when it began): it goes with its lines and the clients' data. Keyed by the batch.
    kind: "ops.import_expire",
    lane: "maintenance",
    trigger: "I",
    reconciler: "worker.reconcile_import_expire",
    leaseSeconds: 30,
    maxAttempts: 5,
    backoffSeconds: [60, 300, 900],
  },
  {
    // An audio of an account transcribed (parity CA-030): the client or the firm sent it; on the interactive lane, which
    // waits for its measure. Keyed by the account.
    kind: "cases.account_transcribe",
    lane: "ai-interactive",
    trigger: "E",
    reconciler: "worker.reconcile_account_transcribe",
    leaseSeconds: 300,
    maxAttempts: 3,
    backoffSeconds: [30, 120],
  },
  {
    // The order of a case's facts written from every account ready (parity CA-031, CA-032): by an account that came, a
    // transcription done, the client saying it is wrong, or a person returning it. Keyed by the case.
    kind: "cases.account_order",
    lane: "ai-interactive",
    trigger: "E",
    reconciler: "worker.reconcile_account_order",
    leaseSeconds: 240,
    maxAttempts: 3,
    backoffSeconds: [30, 120],
  },
  {
    // An order that waited for a person, decided (the task's on_decided): it acts on the case. Keyed by the approval.
    kind: "cases.account_decided",
    lane: "core",
    trigger: "E",
    reconciler: "worker.reconcile_account_decided",
    leaseSeconds: 30,
    maxAttempts: 5,
    backoffSeconds: [10, 60, 300],
  },
  {
    // The lawsuit a case becomes, planned once every claimant signed (TB-016): the rule @onejur/rules/processo plans the
    // kind, the forum, the state court and the comarca from the record; the database keeps it, confirmed where the firm
    // lets OneJur plan alone. Enqueued by worker.case_advance (E). Keyed by the case.
    kind: "lawsuits.plan",
    lane: "core",
    trigger: "E",
    reconciler: "worker.reconcile_lawsuit_plan",
    leaseSeconds: 30,
    maxAttempts: 5,
    backoffSeconds: [10, 60, 300],
  },
  {
    // The piece of a planned lawsuit written or rewritten by the AI (IA-032, IA-037): read by the rule, kept as a
    // version, approved by OneJur where the gate passes and the firm lets it. Enqueued when the piece starts and by a
    // lawyer's request for a new version (E). Keyed by the piece.
    kind: "lawsuits.piece_write",
    lane: "ai-background",
    trigger: "E",
    reconciler: "worker.reconcile_piece",
    leaseSeconds: 600,
    maxAttempts: 3,
    backoffSeconds: [60, 300],
  },
  {
    // An approved piece issued on the firm's paper, its marks filled from the lawsuit (IA-039): enqueued at approval
    // (E). Keyed by the piece.
    kind: "lawsuits.piece_issue",
    lane: "render",
    trigger: "E",
    reconciler: "worker.reconcile_piece",
    leaseSeconds: 120,
    maxAttempts: 3,
    backoffSeconds: [30, 120],
  },
  {
    // The petition a lawyer sent ready made the petition's PDF (2026-12-17): a PDF kept as it is, a Word document made a
    // PDF by the office suite beside the worker. Enqueued when the lawyer says the bytes arrived (E); a file still
    // being measured defers it a few seconds. Keyed by the piece; three tries of five minutes at most.
    kind: "lawsuits.piece_receive",
    lane: "render",
    trigger: "E",
    reconciler: "worker.reconcile_piece",
    leaseSeconds: 300,
    maxAttempts: 3,
    backoffSeconds: [60, 300],
  },
  {
    // The facts of a petition's version written in plain words for the client to check (IA-044), with nobody's name in
    // what the AI reads and the names given back. Enqueued once a version has nothing left to complete (E). Keyed by
    // the piece.
    kind: "lawsuits.piece_facts_write",
    lane: "ai-background",
    trigger: "E",
    reconciler: "worker.reconcile_piece",
    leaseSeconds: 300,
    maxAttempts: 3,
    backoffSeconds: [60, 300],
  },
];
