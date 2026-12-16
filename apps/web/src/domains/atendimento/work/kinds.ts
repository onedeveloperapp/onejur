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
  {
    // OneJur's words to a client about a meeting after a lawyer's outcome (parity AT-032): the new free times, or that
    // the case goes on; inside the 24 hours only, else a person is called. Keyed by the meeting.
    kind: "msg.meeting_word",
    lane: "send",
    trigger: "E",
    reconciler: "worker.reconcile_meeting_word",
    leaseSeconds: 45,
    maxAttempts: 5,
    backoffSeconds: [20, 60, 180, 300],
  },
  {
    // The reminder of a meeting set, a day before it begins (parity AT-032; docs/PLANO.md 4.5, line 64), inside the
    // 24 hours only, else recorded as not sent. Keyed by the meeting.
    kind: "msg.meeting_reminder",
    lane: "send",
    trigger: "E",
    reconciler: "worker.reconcile_meeting_reminder",
    leaseSeconds: 45,
    maxAttempts: 5,
    backoffSeconds: [20, 60, 180, 300],
  },
  {
    // A browser's notice to a person of the firm (parity AT-054): a line of their bell, or a client's message in a
    // conversation they hold, enqueued only when the person has a device. Best effort: one that did not go is not
    // tried again, the bell and the attendance still say it. Keyed by n:<line> or m:<message>.
    kind: "msg.push",
    lane: "send",
    trigger: "E",
    reconciler: "worker.reconcile_push",
    leaseSeconds: 30,
    maxAttempts: 1,
    backoffSeconds: [],
  },
  {
    // The client's link written by OneJur on the WhatsApp (parity AT-047): woken by the client's message, and by the
    // net for a case whose link is still owed. Keyed by the case.
    kind: "msg.client_link",
    lane: "send",
    trigger: "E",
    reconciler: "worker.reconcile_client_link",
    leaseSeconds: 45,
    maxAttempts: 3,
    backoffSeconds: [30, 120],
  },
  {
    // The signing links written by OneJur on the WhatsApp (parity AT-041; docs/PLANO.md 4.5, line 85): enqueued when an
    // envelope opens and when the client writes, the net for what is still owed. Keyed by the case.
    kind: "msg.signature_link",
    lane: "send",
    trigger: "E",
    reconciler: "worker.reconcile_signature_link",
    leaseSeconds: 45,
    maxAttempts: 3,
    backoffSeconds: [30, 120],
  },
  {
    // A media a client sent, fetched from the vendor and kept among the firm's files, joined to the case where OneJur
    // had asked a document (parity AT-012, AT-034). The vendor keeps a media 7 days: a try it could not answer is
    // tried again. Keyed by the message.
    kind: "msg.fetch_media",
    lane: "send",
    trigger: "E",
    reconciler: "worker.reconcile_fetch_media",
    leaseSeconds: 120,
    maxAttempts: 6,
    backoffSeconds: [30, 120, 600, 1800, 3600],
  },
  {
    // An audio a client sent, heard by the version that hears audio (Gemini; D26; the user, 2026-12-16), so OneJur's turn
    // reads what the person said; the turn waits for it a short while. Keyed by the message.
    kind: "msg.transcribe_audio",
    lane: "ai-interactive",
    trigger: "E",
    reconciler: "worker.reconcile_transcribe_audio",
    leaseSeconds: 180,
    maxAttempts: 3,
    backoffSeconds: [15, 60],
  },
  {
    // OneJur's word about documents in the conversation (parity AT-040): what arrived said back and the next asked, one
    // at a time; woken when a link goes and when a file joins the case. Keyed by the conversation.
    kind: "msg.paper_ask",
    lane: "send",
    trigger: "E",
    reconciler: "worker.reconcile_paper_ask",
    leaseSeconds: 45,
    maxAttempts: 3,
    backoffSeconds: [30, 120],
  },
  {
    // The check of a client's data in the conversation (parity AT-042; docs/PLANO.md 4.5, line 17): begun when the
    // identity is accepted and nothing more is asked, and going on with each answer. Keyed by the conversation.
    kind: "msg.data_check",
    lane: "send",
    trigger: "E",
    reconciler: "worker.reconcile_data_check",
    leaseSeconds: 45,
    maxAttempts: 3,
    backoffSeconds: [20, 60],
  },
  {
    // The questions about what the client's account lacks, asked in the conversation one at a time (parity AT-043;
    // docs/PLANO.md 4.5, line 18): woken when a round is made, when a document asked or the check of the data stops
    // holding the conversation, and when the client writes or answers. Keyed by the conversation.
    kind: "msg.question",
    lane: "send",
    trigger: "E",
    reconciler: "worker.reconcile_question",
    leaseSeconds: 45,
    maxAttempts: 3,
    backoffSeconds: [20, 60],
  },
  {
    // A client's wait OneJur held past the 24 hours in which it may write, dropped and never counted (parity AT-052):
    // due at the instant the wait opened plus 24 hours. Keyed by the wait.
    kind: "msg.wait_window",
    lane: "core",
    trigger: "I",
    reconciler: "worker.reconcile_wait_window",
    leaseSeconds: 30,
    maxAttempts: 3,
    backoffSeconds: [60, 300],
  },
  {
    // The attendant's test phone (parity AT-038): the answer the attendant would give to what a person of the firm
    // wrote, with the firm's AI, while they wait; nothing else is written. Keyed by the test conversation.
    kind: "msg.attendant_test",
    lane: "ai-interactive",
    trigger: "E",
    reconciler: "worker.reconcile_attendant_test",
    leaseSeconds: 120,
    maxAttempts: 2,
    backoffSeconds: [10],
  },
  {
    // The suggested answer (parity AT-037): "Sugerir" in a conversation, written by the firm's AI while the person
    // waits; only the suggestion's row is written. Keyed by the suggestion.
    kind: "msg.suggest",
    lane: "ai-interactive",
    trigger: "E",
    reconciler: "worker.reconcile_suggest",
    leaseSeconds: 120,
    maxAttempts: 2,
    backoffSeconds: [10],
  },
  {
    // A message for later (parity AT-050; docs/PLANO.md 4.5, line 105): at the instant its author chose, sent under
    // the rules of that moment, or kept for its author with why. Keyed by the message for later.
    kind: "msg.send_scheduled",
    lane: "send",
    trigger: "I",
    reconciler: "worker.reconcile_send_scheduled",
    leaseSeconds: 45,
    maxAttempts: 5,
    backoffSeconds: [20, 60, 180, 300],
  },
  {
    // A linking of a number by WhatsApp Web, of a firm or OneJur's own (the user, 2026-12-15): the session made or
    // started at the platform's OpenWA, each QR written on the linking as it comes, until the phone reads it (the number
    // recorded) or five minutes pass. Keyed by the linking.
    kind: "msg.web_link",
    lane: "external",
    trigger: "E",
    reconciler: "worker.reconcile_web_link",
    leaseSeconds: 420,
    maxAttempts: 3,
    backoffSeconds: [5, 30],
  },
  {
    // A session of OpenWA no number uses any more, unlinked from the phone and removed (the user, 2026-12-15). Keyed by
    // the session.
    kind: "msg.web_unlink",
    lane: "external",
    trigger: "E",
    reconciler: "worker.reconcile_web_unlink",
    leaseSeconds: 60,
    maxAttempts: 5,
    backoffSeconds: [60, 300, 900],
  },
  {
    // Whether each number of WhatsApp Web answers, asked of OpenWA every five minutes (the user, 2026-12-15): offline
    // for long tells who manages the firm; OneJur's own raises an alert to the operators.
    kind: "msg.web_watch",
    lane: "external",
    trigger: "P",
    leaseSeconds: 120,
    maxAttempts: 1,
    backoffSeconds: [60],
    every: "5 minutes",
  },
  {
    // A line of the bell that cannot wait, sent to the person's own WhatsApp from OneJur's number (the user,
    // 2026-12-15), claimed once before the call. Keyed by its reservation (ops.outbound_notices).
    kind: "msg.team_whatsapp",
    lane: "send",
    trigger: "E",
    reconciler: "worker.reconcile_team_whatsapp",
    leaseSeconds: 45,
    maxAttempts: 3,
    backoffSeconds: [30, 120],
  },
];
