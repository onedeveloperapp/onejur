// The kinds of work of the books' part "dinheiro" (docs/PLANO.md 4.5, F10): a case's fees and the clients' money. Data
// only: joined by kinds.ts.
import type { KindDeclaration } from "../../../infra/worker/types.ts";

export const kinds: readonly KindDeclaration[] = [
  {
    // A client's paper issued as the firm's document with a public code (FI-033, FI-063; 4.5, lines 21 and 44): the
    // receipt of a payment of a case's bill, or the statement of account of a part passed on or paid by the court,
    // written on the firm's letterhead, stamped, stored and recorded once whatever the tries; after the last try it waits
    // for a person (fin.recibo_espera, fin.prestacao_espera). Enqueued in the transaction of the payment or the transfer
    // where the paper is OneJur's (client_receipt), or by "Emitir" (E). Keyed by the paper.
    kind: "fin.issue_client_paper",
    lane: "render",
    trigger: "E",
    reconciler: "worker.reconcile_fin_paper",
    leaseSeconds: 120,
    maxAttempts: 5,
    backoffSeconds: [30, 120, 600],
  },
  {
    // A case's fees written as its bills (FI-043, FI-044): the firm's terms in force once the client signed the fee
    // contract (enqueued where the signature is recorded), or the fees a person set; then, with the books open, the
    // bills of honorarios-v1 once. Keyed by the case; the hourly net also writes the bills of fees set while the books
    // were closed.
    kind: "fin.fees_on_contract",
    lane: "core",
    trigger: "E",
    reconciler: "worker.reconcile_fin_fees",
    leaseSeconds: 30,
    maxAttempts: 5,
    backoffSeconds: [10, 60, 300],
  },
  {
    // A fee per act (FI-045): a hearing held (enqueued by the hearing's result) or an appeal the firm makes for the
    // client (enqueued by the way of appeal the lawyer takes), decided by honorario-por-ato-v1 and written once. Keyed
    // hearing:<id> or appeal:<id>.
    kind: "fin.act_fee",
    lane: "core",
    trigger: "E",
    reconciler: "worker.reconcile_fin_act_fee",
    leaseSeconds: 30,
    maxAttempts: 5,
    backoffSeconds: [10, 60, 300],
  },
  {
    // An alvará's success fee (FI-046), decided by exito-v1 and written once. Enqueued by the alvará registered as
    // received or read in the statement (E). Keyed by the court's fact.
    kind: "fin.success_fee",
    lane: "core",
    trigger: "E",
    reconciler: "worker.reconcile_fin_success",
    leaseSeconds: 30,
    maxAttempts: 5,
    backoffSeconds: [10, 60, 300],
  },
  {
    // An alvará registered as received makes its release on the path chosen, which owes its split (FI-055, FI-090).
    // Enqueued by the lawsuits' command that registers it (E). Keyed by the court's fact.
    kind: "fin.release_received",
    lane: "core",
    trigger: "E",
    reconciler: "worker.reconcile_fin_release",
    leaseSeconds: 30,
    maxAttempts: 5,
    backoffSeconds: [10, 60, 300],
  },
  {
    // A release split by claimant (FI-056 to FI-061; 4.5, line 21): repasse-v1 computes the parts and the day each is
    // passed on by the court's calendar; the database records them only when they add up to what arrived, and what the
    // firm kept becomes its revenue. Enqueued by the release made (E). Keyed by the release.
    kind: "fin.split_release",
    lane: "core",
    trigger: "E",
    reconciler: "worker.reconcile_fin_split",
    leaseSeconds: 30,
    maxAttempts: 5,
    backoffSeconds: [10, 60, 300],
  },
  {
    // The fee terms OneJur reads from the firm's own fee contract (FI-042): enqueued where the firm's default contract
    // model comes, changes or leaves (private.models_fee_reading), by "Ler de novo" of who decides, and by the hourly
    // net for a contract never read as it is now. The task financeiro.honorarios.leitura runs while a person may wait
    // on the setup's step "Assinatura"; each value is kept only when the contract's words say it (the rule
    // leitura-de-honorarios). Keyed by the firm: one reading at a time.
    kind: "fin.fee_terms_read",
    lane: "ai-interactive",
    trigger: "E",
    reconciler: "worker.reconcile_fee_terms_reading",
    leaseSeconds: 240,
    maxAttempts: 3,
    backoffSeconds: [30, 120],
  },
];
