import { timingSafeEqual } from "node:crypto";

import { readReference } from "@onejur/billing/reference";
import { toCents, type BillingEvent } from "@onejur/billing/types";

/**
 * The provider's webhook, read with no network (Asaas's reference, read on 2026-12-10): the token configured for the
 * webhook comes in `asaas-access-token`; the body is `{ id, event, dateCreated, payment | subscription }`; a delivery
 * may come more than once with the same `id`; the receiver answers 200 once it kept the event, and fifteen failures in
 * a row may pause the provider's queue.
 */
export const TOKEN_HEADER = "asaas-access-token";

/** The provider asks a token of 32 to 255 characters with no space; a shorter one is refused here too. */
export const tokenShapeOk = (token: string | null | undefined): token is string =>
  typeof token === "string" && token.length >= 32 && token.length <= 255 && !/\s/u.test(token);

/** Whether the delivery carries the configured token, compared in constant time. A missing setting refuses all. */
export function tokenOk(received: string | null | undefined, expected: string | null | undefined): boolean {
  if (!tokenShapeOk(expected) || typeof received !== "string") return false;
  const a = Buffer.from(received, "utf8");
  const b = Buffer.from(expected, "utf8");
  return a.length === b.length && timingSafeEqual(a, b);
}

const PAID = new Set(["PAYMENT_CONFIRMED", "PAYMENT_RECEIVED"]);
const FAILED = new Set(["PAYMENT_OVERDUE", "PAYMENT_CREDIT_CARD_CAPTURE_REFUSED"]);
const REFUNDED = new Set(["PAYMENT_REFUNDED", "PAYMENT_PARTIALLY_REFUNDED"]);
const CHARGEBACK = new Set(["PAYMENT_CHARGEBACK_REQUESTED", "PAYMENT_CHARGEBACK_DISPUTE"]);
const ENDED = new Set(["SUBSCRIPTION_DELETED", "SUBSCRIPTION_INACTIVATED"]);

type Fields = Record<string, unknown>;
const text = (value: unknown): string | null => (typeof value === "string" && value.length > 0 ? value : null);
const day = (value: unknown): string | null => {
  const found = /^(\d{4}-\d{2}-\d{2})/u.exec(text(value) ?? "");
  return found ? found[1]! : null;
};
const object = (value: unknown): Fields | null =>
  value !== null && typeof value === "object" && !Array.isArray(value) ? (value as Fields) : null;

/**
 * The event as OneJur reads it, or null when the body is not an event at all (the route answers 400). An event the
 * subscription does not act on is `ignored`, kept by its id all the same.
 */
export function readEvent(body: unknown): BillingEvent | null {
  const root = object(body);
  const id = text(root?.id);
  const event = text(root?.event);
  if (!root || !id || !event) return null;

  if (event.startsWith("PAYMENT_")) {
    const payment = object(root.payment);
    const chargeId = text(payment?.id);
    if (!payment || !chargeId) return null;
    const subscriptionId = text(payment.subscription);
    const reference = readReference(text(payment.externalReference)) ? text(payment.externalReference) : null;
    const invoiceUrl = text(payment.invoiceUrl);
    if (PAID.has(event)) {
      const paidOn = day(payment.clientPaymentDate) ?? day(payment.paymentDate) ?? day(payment.confirmedDate);
      if (!paidOn) return { kind: "ignored", id, event };
      return {
        kind: "paid",
        id,
        chargeId,
        subscriptionId,
        valueCents: toCents(payment.value),
        paidOn,
        cycleStart: day(payment.dueDate),
        invoiceUrl,
        reference,
      };
    }
    if (FAILED.has(event))
      return {
        kind: "failed",
        id,
        chargeId,
        subscriptionId,
        valueCents: toCents(payment.value),
        invoiceUrl,
        reference,
      };
    if (REFUNDED.has(event)) return { kind: "reverted", id, chargeId, subscriptionId, how: "refund", reference };
    if (CHARGEBACK.has(event)) return { kind: "reverted", id, chargeId, subscriptionId, how: "chargeback", reference };
    return { kind: "ignored", id, event };
  }

  if (event.startsWith("SUBSCRIPTION_")) {
    const subscription = object(root.subscription);
    const subscriptionId = text(subscription?.id);
    if (!subscription || !subscriptionId) return null;
    if (ENDED.has(event)) {
      const reference = text(subscription.externalReference);
      return { kind: "canceled", id, subscriptionId, reference: readReference(reference) ? reference : null };
    }
    return { kind: "ignored", id, event };
  }

  return { kind: "ignored", id, event };
}
