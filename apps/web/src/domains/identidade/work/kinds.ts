// The identity's kinds of work (docs/PLANO.md 4.5). Data only: read by the generator of ops.job_kinds.
import type { KindDeclaration } from "../../../infra/worker/types.ts";

export const kinds: readonly KindDeclaration[] = [
  {
    // The operator asked the firm to let the support in (E: admin.request_support_access): the line of attention for
    // who decides for the firm and an e-mail to each of them, reserved once per request and person. Keyed by the
    // request.
    kind: "core.support_request",
    lane: "core",
    trigger: "E",
    reconciler: "worker.reconcile_support_request",
    leaseSeconds: 30,
    maxAttempts: 5,
    backoffSeconds: [30, 120, 600],
  },
  {
    // The support's access reached its end with nobody ending it (I: core.support_authorizations.ends_at, written
    // with the authorization): close the row, so the card open on a screen moves. Keyed by the authorization.
    kind: "core.support_access_lapse",
    lane: "maintenance",
    trigger: "I",
    reconciler: "worker.reconcile_support_access_lapse",
    leaseSeconds: 30,
    maxAttempts: 5,
    backoffSeconds: [60, 300, 900],
  },
  {
    // A support visit reached its minutes (I: ops.support_visits.ends_at, written with the visit): close the row, so
    // the firm's list of visits moves. Keyed by the visit.
    kind: "ops.support_visit_lapse",
    lane: "maintenance",
    trigger: "I",
    reconciler: "worker.reconcile_support_visit_lapse",
    leaseSeconds: 30,
    maxAttempts: 5,
    backoffSeconds: [60, 300, 900],
  },
  {
    // A connection reached the validity its vendor gave (I: core.connections.expires_at, written with the seal; line
    // 100 of the map): its token is discarded, so the card open on a screen moves. Keyed by the connection.
    kind: "core.connection_expire",
    lane: "maintenance",
    trigger: "I",
    reconciler: "worker.reconcile_connection_expire",
    leaseSeconds: 30,
    maxAttempts: 5,
    backoffSeconds: [60, 300, 900],
  },
  {
    // VAULT_KEYS gained a newer version (E: worker.vault_key_seen when the worker starts; line 100 of the map): every
    // token an older key sealed is sealed again under the newest, a batch at a time; one nothing opens any more is
    // discarded and its account says so. Never a lawyer's custody. Keyed by the key version.
    kind: "custody.rekey",
    lane: "maintenance",
    trigger: "E",
    reconciler: "worker.reconcile_custody_rekey",
    leaseSeconds: 300,
    maxAttempts: 4,
    backoffSeconds: [300, 900, 3600],
  },
  {
    // The court's code a lawyer typed for a batch reached its two minutes (I: custody.batch_codes.expires_at, written
    // with the code): nobody took it, so it is discarded. Keyed by the batch.
    kind: "custody.code_expire",
    lane: "maintenance",
    trigger: "I",
    reconciler: "worker.reconcile_custody_code_expire",
    leaseSeconds: 30,
    maxAttempts: 5,
    backoffSeconds: [30, 120, 600],
  },
  {
    // The nightly check of the setups (docs/PLANO.md 4.2; parity ID-028): every firm's steps done and lines of what
    // waits brought up to their facts again. The writes keep them right; time alone moves one (an invitation that
    // expired takes the team's step back).
    kind: "core.setup_reconcile",
    lane: "maintenance",
    trigger: "P",
    leaseSeconds: 300,
    maxAttempts: 3,
    backoffSeconds: [600, 3600],
    every: "1 day",
  },
  {
    // OneJur writes the firm's profile (parity ID-035): asked by the step "Perfil", or the first time by saving how
    // the firm works; the site read once where the person gave its address, the task escritorio.personalidade run
    // while the person waits, and the draft kept within the rules for everybody, which the database checks again.
    // Keyed by the firm: one writing at a time.
    kind: "core.personality",
    lane: "ai-interactive",
    trigger: "E",
    reconciler: "worker.reconcile_personality",
    leaseSeconds: 240,
    maxAttempts: 3,
    backoffSeconds: [30, 120],
  },
  {
    // OneJur writes the script of one of the firm's own areas (parity ID-036): the first one asked by itself once the
    // profile is approved, another by the step "Roteiros"; the task escritorio.roteiro run while the person waits, and
    // the draft kept within the rules for everybody and its shape, which the database checks again. Keyed by the
    // area: one writing at a time.
    kind: "core.area_script",
    lane: "ai-interactive",
    trigger: "E",
    reconciler: "worker.reconcile_area_scripts",
    leaseSeconds: 240,
    maxAttempts: 3,
    backoffSeconds: [30, 120],
  },
  {
    // OneJur copies the firm's letterhead as its paper (parity ID-033, IA-062): of a PDF, its first two pages with the
    // text of a document taken out; a Word document, its body emptied and made a PDF by LibreOffice beside the worker
    // (the service office, OFFICE_URL); each page measured, the paper kept as a file and the person told on the bell.
    // A file still being measured defers the job a few seconds. Keyed by the firm: one copy at a time; three tries of
    // ten minutes at most.
    kind: "core.letterhead_convert",
    lane: "render",
    trigger: "E",
    reconciler: "worker.reconcile_letterhead_convert",
    leaseSeconds: 600,
    maxAttempts: 3,
    backoffSeconds: [60, 300],
  },
  {
    // A person's request to delete their account nears its day unanswered (I: core.person_data_requests.remind_at,
    // written with the request; parity ID-A13): the operators hear of it once more. Keyed by the request.
    kind: "core.data_request_due",
    lane: "maintenance",
    trigger: "I",
    reconciler: "worker.reconcile_data_request_due",
    leaseSeconds: 30,
    maxAttempts: 5,
    backoffSeconds: [60, 300, 900],
  },
];
