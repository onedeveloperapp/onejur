// The courts' kinds of work (docs/PLANO.md 4.5, lines 28, 29 and 76 to 78). Data only: read by the generator of
// ops.job_kinds.
import type { KindDeclaration } from "../../../infra/worker/types.ts";

export const kinds: readonly KindDeclaration[] = [
  {
    // The DJEN read for one registration at the bar of a person of a firm (parity TB-023): the days still to read, a
    // listing whole or an error, fewer days asked when one listing cannot hold them, each communication kept once by
    // its hash. Due at the instant the reading is next due (I: a new registration and "Ler o DJEN agora" make it due
    // now); one registration at a time, from the one place the worker runs (source djen). Keyed by registration and firm.
    kind: "lawsuits.djen_capture",
    lane: "external",
    trigger: "I",
    reconciler: "worker.reconcile_djen_capture",
    source: "djen",
    leaseSeconds: 300,
    maxAttempts: 3,
    backoffSeconds: [300, 900],
  },
  {
    // OneJur's one reading of a publication (parity TB-024 to TB-027): the triage, the deadline or the hearing the text
    // gives, checked by the rule before anything is taken, and what the publication asks of the firm. Enqueued when a
    // publication is kept (E) or a person's triage asks a part never read; the hourly net asks again every publication
    // still waiting. Keyed by the publication.
    kind: "lawsuits.publication_read",
    lane: "ai-background",
    trigger: "E",
    reconciler: "worker.reconcile_publication_read",
    leaseSeconds: 300,
    maxAttempts: 3,
    backoffSeconds: [60, 600],
  },
  {
    // The same reading of what already passed of a lawsuit's history (D31, the owner, 2026-12-15: the whole twelve
    // months read, so its phase and what the court decided are known), in the batch lane, where nobody waits: no
    // deadline nor hearing is read of it, and nobody is asked to triage it. Enqueued when the history is kept (E); the
    // hourly net asks again every one still waiting. Keyed by the publication.
    kind: "lawsuits.history_publication_read",
    lane: "ai-batch",
    trigger: "E",
    reconciler: "worker.reconcile_history_publication_read",
    leaseSeconds: 300,
    maxAttempts: 3,
    backoffSeconds: [300, 3600],
  },
  {
    // A deadline counted by the rule over the court's calendar (parity TB-036 to TB-042; prazo-v3): settled as the firm
    // lets, or sent to be seen again when the count moved under a confirmed day. Enqueued when a deadline is written,
    // asked again or its calendar changes (E); the hourly net asks again every deadline still being counted. Keyed by
    // the deadline.
    kind: "lawsuits.deadline_count",
    lane: "core",
    trigger: "E",
    reconciler: "worker.reconcile_deadline_count",
    leaseSeconds: 30,
    maxAttempts: 5,
    backoffSeconds: [10, 60, 300],
  },
  {
    // The limit to register for oral argument at a session of judgment (parity TB-057; sustentacao-v2), counted by the
    // court's rule over its calendar, never after the true one. Enqueued when a session is read or written (E); the
    // hourly net asks again every session with no limit and no failure. Keyed by the session.
    kind: "lawsuits.session_limit",
    lane: "core",
    trigger: "E",
    reconciler: "worker.reconcile_session_limit",
    leaseSeconds: 30,
    maxAttempts: 5,
    backoffSeconds: [10, 60, 300],
  },
  {
    // The filing package of a lawsuit (parity TB-072): the issued petition, the claimants' signed powers of attorney
    // and their accepted documents, in the order and under the names the court's system reads best, a photo made a PDF
    // and a PDF cut under the system's limit, each file stored; what the system will not take said as a problem.
    // Enqueued when the package is asked (E); the hourly net asks again every package still being built. Keyed by the
    // package.
    kind: "filing.build_package",
    lane: "render",
    trigger: "E",
    reconciler: "worker.reconcile_package",
    leaseSeconds: 300,
    maxAttempts: 3,
    backoffSeconds: [60, 300],
  },
  {
    // What holds a package, by the one rule (parity TB-073; @onejur/rules/protocolo), kept with the rule's version:
    // ready for the lawsuit's lawyers, held with why, or built again when the lawsuit changed under it. Enqueued when
    // the package is built (E); the hourly net reads every built package again, so what it says never stays behind its
    // facts. Keyed by the package.
    kind: "filing.package_check",
    lane: "core",
    trigger: "E",
    reconciler: "worker.reconcile_package_check",
    leaseSeconds: 30,
    maxAttempts: 5,
    backoffSeconds: [10, 60, 300],
  },
  {
    // The files of a package signed with a lawyer's cloud signature, where the court's system takes each file signed
    // (parity TB-076; custody 1): the custody opened for those files alone, a .p7s of each kept beside it. Enqueued when
    // the rule finds files to sign and a lawyer of the lawsuit has a live authorization, or when one authorizes (E);
    // the hourly net asks again every package with files to sign and someone to sign. One PSC call at a time per two
    // (source psc). Keyed by the package.
    kind: "filing.sign_package",
    lane: "external",
    trigger: "E",
    reconciler: "worker.reconcile_package_sign",
    source: "psc",
    leaseSeconds: 300,
    maxAttempts: 3,
    backoffSeconds: [60, 600],
  },
  {
    // A hearing written on the firm's Google calendar (parity TB-055): created or replaced by its own id, or taken out
    // when cancelled; a stopped calendar is said and not tried again. Enqueued when a hearing is written or changed, and
    // when the firm connects its calendar (E); the hourly net asks again every hearing whose event is behind it.
    // Keyed by the hearing.
    kind: "lawsuits.calendar_sync",
    lane: "external",
    trigger: "E",
    reconciler: "worker.reconcile_calendar_sync",
    source: "google-calendar",
    leaseSeconds: 60,
    maxAttempts: 5,
    backoffSeconds: [60, 300, 1800],
  },
  {
    // What a lawsuit came to, read from a publication triaged as a decision, a payment or a notice (parity TB-063 to
    // TB-066): its facts kept as OneJur's, or waiting for a person; and whether the case is over (TB-069). Enqueued by
    // the triage (E); the hourly net asks again every such publication not read. Keyed by the publication.
    kind: "lawsuits.outcome_read",
    lane: "core",
    trigger: "E",
    reconciler: "worker.reconcile_outcome_read",
    leaseSeconds: 30,
    maxAttempts: 5,
    backoffSeconds: [10, 60, 300],
  },
  {
    // A batch a lawyer approved for OneJur's browser, filed on the court's screen with their sealed login (parity
    // TB-088 to TB-097): the whole batch in one run, the court's code asked of the lawyer through OneJur, a held summary
    // waited for. Its own claim on the batch guards it, so a lease that ends (an hour) never files twice. The browser's process
    // alone takes this lane. Enqueued by the approval and the lawyer's word (E).
    kind: "filing.browser_batch",
    lane: "browser",
    trigger: "E",
    reconciler: "worker.reconcile_browser_batch",
    leaseSeconds: 3600,
    maxAttempts: 3,
    backoffSeconds: [60, 300],
  },
  {
    // A batch a lawyer approved where the court opened its channel for machines and the firm gave its MNI credential
    // (the owner, 2026-12-15, D53; parity TB-078): each lawsuit sent by the MNI, never twice. The browser's process
    // alone takes it, because only it opens the credential, from the server's fixed address. A court that cannot be
    // reached is tried again with a growing wait (nothing was sent); after the last try the batch stops with why. A
    // batch longer than the reservation is taken again by the next try, from where it stopped. Enqueued by the
    // approval (E).
    kind: "filing.mni_batch",
    lane: "browser",
    trigger: "E",
    reconciler: "worker.reconcile_mni_batch",
    leaseSeconds: 1800,
    maxAttempts: 6,
    backoffSeconds: [300, 900, 1800, 3600],
  },
  {
    // A court login the lawyer just gave, checked by OneJur's browser: it signs in and stops where the court asks its
    // code (parity TB-088). Enqueued when the login is sealed (E).
    kind: "filing.login_check",
    lane: "browser",
    trigger: "E",
    reconciler: "worker.reconcile_login_check",
    leaseSeconds: 180,
    maxAttempts: 3,
    backoffSeconds: [60, 600],
  },
  {
    // A court's screen the lawyer's extension asked OneJur to read (parity TB-099): the AI in production, the stand-in
    // court's own planner outside it, from the screen's structure and the facts' names; the extension's call reads the
    // answer. Enqueued by the call (E); keyed by the reading.
    kind: "filing.screen_plan",
    lane: "ai-interactive",
    trigger: "E",
    reconciler: "worker.reconcile_screen_plan",
    leaseSeconds: 120,
    maxAttempts: 2,
    backoffSeconds: [5],
  },
  {
    // A package ready for days with no filing (parity TB-082): its lawyers reminded on the bell, on a business day, at
    // most the rounds of the setting. Kept for its day when the package is ready (I); the tick asks again.
    kind: "filing.wait_reminder",
    lane: "send",
    trigger: "I",
    reconciler: "worker.reconcile_wait_reminder",
    leaseSeconds: 30,
    maxAttempts: 5,
    backoffSeconds: [60, 600],
  },
  {
    // One look an hour at the DJEN, a state court at a time (parity TB-015): whether it answered, in how long, what it
    // saw; a DJEN that stopped answering is told to the firms that read it.
    kind: "lawsuits.djen_probe",
    lane: "external",
    trigger: "P",
    every: "1 hour",
    leaseSeconds: 60,
    maxAttempts: 1,
    backoffSeconds: [60],
    source: "djen",
  },
  {
    // A lawsuit's history in the DJEN, by its number, on the lawyer's request (parity TB-030). Enqueued by the request
    // (E); the hourly net asks again every reading asked and not done.
    kind: "lawsuits.djen_history",
    lane: "external",
    trigger: "E",
    reconciler: "worker.reconcile_djen_history",
    leaseSeconds: 120,
    maxAttempts: 4,
    backoffSeconds: [300, 1800, 7200],
    source: "djen",
  },
  {
    // A filing whose answer was lost, looked for in the DJEN (parity TB-086): an hour after it went, then every six
    // hours within ten days, until the one act that matches it.
    kind: "filing.lookup_djen",
    lane: "external",
    trigger: "I",
    reconciler: "worker.reconcile_lookup_djen",
    leaseSeconds: 120,
    maxAttempts: 2,
    backoffSeconds: [600],
    source: "djen",
  },
  {
    // The course of a lawsuit read at its court by the number (parity TB-061): kept for its day, at night for TJGO's
    // Projudi (I), at once when a person asks (E); one reading at a time (source court_course).
    kind: "lawsuits.read_course",
    lane: "external",
    trigger: "I",
    reconciler: "worker.reconcile_read_course",
    leaseSeconds: 120,
    maxAttempts: 2,
    backoffSeconds: [600],
    source: "court_course",
  },
  {
    // The monthly rates of the IPCA and the Selic from the Banco Central (parity TB-067), once a day.
    kind: "ref.indices_fetch",
    lane: "external",
    trigger: "P",
    every: "1 day",
    leaseSeconds: 120,
    maxAttempts: 3,
    backoffSeconds: [600, 3600],
    source: "bcb",
  },
  {
    // What a final judgment is worth today against its deposit, with the next step (parity TB-067). Enqueued by the
    // facts of a lawsuit (E); the hourly net keeps each amount current to the day.
    kind: "lawsuits.amount_due",
    lane: "maintenance",
    trigger: "E",
    reconciler: "worker.reconcile_amount_due",
    leaseSeconds: 60,
    maxAttempts: 3,
    backoffSeconds: [60, 600],
  },
  {
    // The ways after a sentence or a judgment of appeal, with the one recommended (parity TB-068). Enqueued by the
    // facts of a lawsuit (E); the hourly net asks again every decision with no ways.
    kind: "lawsuits.judgment_paths",
    lane: "core",
    trigger: "E",
    reconciler: "worker.reconcile_judgment_paths",
    leaseSeconds: 30,
    maxAttempts: 3,
    backoffSeconds: [10, 60],
  },
  {
    // The guide of a hearing for who goes (parity TB-051), two business days before it (I); the tick asks again.
    kind: "lawsuits.hearing_brief",
    lane: "ai-background",
    trigger: "I",
    reconciler: "worker.reconcile_hearing_brief",
    leaseSeconds: 300,
    maxAttempts: 3,
    backoffSeconds: [300, 1800],
  },
  {
    // The class and subject of a lawsuit of an area, proposed by OneJur for a lawyer to confirm (parity TB-019).
    // Enqueued when the lawsuit is planned or saved (E); the hourly net asks again.
    kind: "lawsuits.class_propose",
    lane: "ai-background",
    trigger: "E",
    reconciler: "worker.reconcile_class_propose",
    leaseSeconds: 120,
    maxAttempts: 3,
    backoffSeconds: [60, 600],
  },
  {
    // The X-ray of an OAB registration the operator asked (parity TB-035): counts only. Enqueued by the ask (E).
    kind: "lawsuits.djen_xray",
    lane: "external",
    trigger: "E",
    reconciler: "worker.reconcile_djen_xray",
    leaseSeconds: 300,
    maxAttempts: 2,
    backoffSeconds: [300],
    source: "djen",
  },
];
