/**
 * What the provider of OneJur's own subscription does (rule 3; D6): a firm's recurring subscription in reais, monthly
 * or yearly, paid by Pix or card. OneJur bills only its own subscription and never moves a firm's money (the line of
 * the money, the owner, 2026-11-07). The card is typed on the provider's own page, never here: OneJur sees no card.
 * Money is in cents, integers, everywhere; a day is "YYYY-MM-DD" in Brasília.
 */

/**
 * Why a call did not do what it was asked, as a code, never the provider's words:
 *
 * - `document_invalid`: the CPF or CNPJ is not 11 or 14 digits (the one thing the person fixes herself);
 * - `not_found`: the subscription or the charge does not exist at the provider;
 * - `refused`: the provider refused the call itself (a payload it does not take, a wrong key, an account still in
 *   review): the same call refuses again, and `detail` carries the provider's own code for the record;
 * - `unavailable`: no answer, a timeout or the provider failed: the same call may go again.
 */
export type BillingCode = "document_invalid" | "not_found" | "refused" | "unavailable";

export type BillingResult<T extends object = object> =
  ({ ok: true } & T) | { ok: false; code: BillingCode; detail?: string };

export type Cycle = "monthly" | "yearly";
export type Method = "pix" | "credit_card";

/** Who pays: the firm, in the terms the provider needs. Digits only; the mask belongs to the form. */
export interface Payer {
  firmId: string;
  name: string;
  email: string;
  /** CPF (11) or CNPJ (14). */
  document: string;
  postalCode?: string | null;
  addressNumber?: string | null;
  /** DDD and number, 10 or 11 digits. */
  phone?: string | null;
}

/**
 * The provider takes no idempotency key (its reference, read on 2026-12-10, documents none, and it lets a customer
 * be made twice): a call repeated after no answer finds what the first one made and keeps it, the customer by the
 * firm's id and the subscription by its customer and its reference, so it is never made twice.
 */
export interface SubscriptionStart {
  customerId: string;
  valueCents: number;
  cycle: Cycle;
  method: Method;
  /** The first charge's due day. */
  firstDue: string;
  /** What the invoice says the firm pays for. */
  description: string;
  /** The firm and the plan, packed (`packReference`). */
  reference: string;
  /** Where the provider's page sends the person back after paying; dropped if the provider refuses it. */
  returnUrl?: string | null;
}

export type ChargeStatus = "pending" | "paid" | "overdue" | "refunded" | "other";

export interface Charge {
  id: string;
  status: ChargeStatus;
  method: Method | null;
  valueCents: number;
  dueDate: string;
  /** The provider's page of the charge: where a card is typed, and where a Pix is paid when the code is not at hand. */
  invoiceUrl: string;
}

/** A Pix to pay on OneJur's own page: the image of the code and the text to copy. Both or nothing. */
export interface PixCode {
  chargeId: string;
  /** A PNG, in base64. */
  image: string;
  copyPaste: string;
  /** When the code stops being paid, as an instant; null when the provider did not say. */
  expiresAt: string | null;
}

/**
 * What happened at the provider, from its webhook, normalized. `id` is the provider's event id: the inbox keeps it
 * once. `reference` is what `packReference` wrote, read back (`readReference`), or null for what OneJur did not make.
 */
export type BillingEvent =
  | {
      kind: "paid";
      id: string;
      chargeId: string;
      subscriptionId: string | null;
      valueCents: number;
      /** The day it was paid. */
      paidOn: string;
      /** The charge's due day, which is the start of the cycle it pays for. */
      cycleStart: string | null;
      invoiceUrl: string | null;
      reference: string | null;
    }
  | {
      kind: "failed";
      id: string;
      chargeId: string;
      subscriptionId: string | null;
      valueCents: number;
      invoiceUrl: string | null;
      reference: string | null;
    }
  | {
      kind: "reverted";
      id: string;
      chargeId: string;
      subscriptionId: string | null;
      how: "refund" | "chargeback";
      reference: string | null;
    }
  | { kind: "canceled"; id: string; subscriptionId: string; reference: string | null }
  | { kind: "ignored"; id: string; event: string };

export interface BillingProvider {
  readonly name: "asaas" | "fake";
  /** The provider's customer of this firm: found by the firm's id first, then by the document, or made. */
  ensureCustomer(payer: Payer, signal?: AbortSignal): Promise<BillingResult<{ customerId: string }>>;
  /**
   * The subscription and its first charge; for a Pix, the code too. A live subscription of the same customer and
   * reference is kept instead of a second one (`adopted`). Once the subscription exists the call never fails: a charge
   * or a code it could not read is null, and `openCharge` reads it later.
   */
  startSubscription(
    input: SubscriptionStart,
    signal?: AbortSignal,
  ): Promise<BillingResult<{ subscriptionId: string; adopted: boolean; charge: Charge | null; pix: PixCode | null }>>;
  /** The charge that asks to be paid now: the oldest overdue, else the oldest pending, else null. */
  openCharge(subscriptionId: string, signal?: AbortSignal): Promise<BillingResult<{ charge: Charge | null }>>;
  /** The Pix code of a charge still to pay, or null. Never creates a charge. */
  pixCode(chargeId: string, signal?: AbortSignal): Promise<BillingResult<{ pix: PixCode | null }>>;
  /** A new value from the next charge on, the pending charges following it (a change of tier). */
  changeValue(
    subscriptionId: string,
    valueCents: number,
    description: string,
    signal?: AbortSignal,
  ): Promise<BillingResult>;
  /** The last day the subscription renews (a cancellation at the end of the paid period), or null to undo it. */
  endOn(subscriptionId: string, lastDay: string | null, signal?: AbortSignal): Promise<BillingResult>;
  /** Ends the subscription at once (a checkout abandoned); one already gone counts as ended. */
  cancel(subscriptionId: string, signal?: AbortSignal): Promise<BillingResult>;
  /** Whether the account takes Pix now (an account with no active key refuses a Pix charge). */
  pixAvailable(signal?: AbortSignal): Promise<boolean>;
}

/** The digits of a value, or an empty string. */
export const digits = (value: string | null | undefined): string => (value ?? "").replace(/\D/gu, "");

/** A CPF or a CNPJ by its length: the check digits are the form's (`@onejur/fields`), the provider checks them too. */
export const documentOk = (value: string): boolean => value.length === 11 || value.length === 14;

/** Cents to the provider's reais, and back, with no float left over. */
export const toReais = (cents: number): number => Math.round(cents) / 100;
export const toCents = (reais: unknown): number => {
  const value = Number(reais);
  return Number.isFinite(value) ? Math.round(value * 100) : 0;
};

/** The same day of the next cycle, the last day of a shorter month when it has no such day (31 Jan, then 28 Feb). */
export function addCycle(day: string, cycle: Cycle): string {
  const [year, month, date] = day.split("-").map(Number) as [number, number, number];
  const next = cycle === "yearly" ? new Date(Date.UTC(year + 1, month - 1, 1)) : new Date(Date.UTC(year, month, 1));
  const last = new Date(Date.UTC(next.getUTCFullYear(), next.getUTCMonth() + 1, 0)).getUTCDate();
  next.setUTCDate(Math.min(date, last));
  return next.toISOString().slice(0, 10);
}
