// The kinds of work of the firm's own subscription (docs/PLANO.md 4.5, lines 8 and 9 of the map; parity ID-050,
// ID-052 to ID-054). Data only: read by the generator of ops.job_kinds.
import type { KindDeclaration } from "../../../infra/worker/types.ts";

export const kinds: readonly KindDeclaration[] = [
  {
    // An event of the provider kept by the webhook (E: api.billing_webhook_receive): applied to the subscription, its
    // charge and what the firm may. An event whose subscription is not recorded yet tries again for half an hour.
    // Keyed by the inbox row.
    kind: "billing.event",
    lane: "core",
    trigger: "E",
    reconciler: "worker.reconcile_billing_event",
    leaseSeconds: 30,
    maxAttempts: 8,
    backoffSeconds: [20, 60, 300, 900],
  },
  {
    // An instant at which what a firm may changes (I: private.billing_settle enqueues the next one): the end of a paid
    // time, of a grace or of a courtesy, or an end the firm scheduled, which is also ended at the provider. The plan's
    // billing.settle_cancellation, widened to every end. Keyed by the firm.
    kind: "billing.settle",
    lane: "external",
    trigger: "I",
    reconciler: "worker.reconcile_billing_settle",
    leaseSeconds: 60,
    maxAttempts: 6,
    backoffSeconds: [60, 300, 900, 3600],
  },
  {
    // A checkout nobody paid reached its end (I: billing.subscriptions.checkout_expires_at, written by
    // api.checkout_begin): ended at the provider, then abandoned here. Keyed by the subscription.
    kind: "billing.expire_checkout",
    lane: "external",
    trigger: "I",
    reconciler: "worker.reconcile_billing_expire_checkout",
    leaseSeconds: 60,
    maxAttempts: 6,
    backoffSeconds: [60, 300, 900, 3600],
  },
  {
    // A coupon gave all its discounted charges (E: worker.billing_event, when the last of them is paid; D6): the plan's
    // price is given to the provider for the next charges, then kept here. Keyed by the subscription.
    kind: "billing.coupon_end",
    lane: "external",
    trigger: "E",
    reconciler: "worker.reconcile_billing_coupon_end",
    leaseSeconds: 60,
    maxAttempts: 6,
    backoffSeconds: [60, 300, 900, 3600],
  },
  {
    // What every firm uses of its tier, measured once a day (parity ID-054): its people and open invitations beside
    // the seats its plan allows, the line of a ceiling opened or closed and the bell of who manages the firm rung at
    // each share, for the seats and the AI the plan includes. Not recorded as OneJur's work: a daily measure is noise.
    kind: "billing.usage_day",
    lane: "maintenance",
    trigger: "P",
    leaseSeconds: 300,
    maxAttempts: 3,
    backoffSeconds: [600, 3600],
    every: "1 day",
  },
];
