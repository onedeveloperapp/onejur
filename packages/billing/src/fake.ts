import {
  addCycle,
  digits,
  documentOk,
  toReais,
  type BillingCode,
  type BillingProvider,
  type BillingResult,
  type Charge,
  type Cycle,
  type Method,
  type Payer,
  type PixCode,
  type SubscriptionStart,
} from "@onejur/billing/types";

interface FakeSubscription {
  id: string;
  customerId: string;
  valueCents: number;
  cycle: Cycle;
  method: Method;
  description: string;
  reference: string;
  live: boolean;
  endDate: string | null;
}

interface FakeCharge {
  id: string;
  subscriptionId: string;
  valueCents: number;
  method: Method;
  dueDate: string;
  status: "PENDING" | "OVERDUE" | "RECEIVED" | "CONFIRMED" | "REFUNDED";
}

/** A one-pixel PNG: what the fake hands out as a Pix code's image. */
const PIXEL = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=";

/**
 * The provider in memory, deterministic, for the tests and for a machine with no `ASAAS_API_KEY`. What a person does
 * at the provider (pay, let a charge go overdue, ask a refund, end the subscription in the panel) is a method here that
 * changes the state and returns the webhook's body, word for word as the provider would send it.
 */
export class FakeBilling implements BillingProvider {
  readonly name = "fake" as const;
  readonly customers = new Map<string, { id: string; firmId: string; document: string; name: string }>();
  readonly subscriptions = new Map<string, FakeSubscription>();
  readonly charges = new Map<string, FakeCharge>();
  /** Every call, in order, for a test to read: the method and its first argument. */
  readonly calls: Array<{ method: string; target: string }> = [];
  pix = true;
  private sequence = 0;
  private failures: BillingCode[] = [];

  /** The next calls fail with these codes, one each, in order. */
  failNext(...codes: BillingCode[]): void {
    this.failures.push(...codes);
  }

  private next(prefix: string): string {
    this.sequence += 1;
    return `${prefix}_fake${String(this.sequence).padStart(6, "0")}`;
  }

  private failure(method: string, target: string): { ok: false; code: BillingCode } | null {
    this.calls.push({ method, target });
    const code = this.failures.shift();
    return code ? { ok: false, code } : null;
  }

  private charge(row: FakeCharge): Charge {
    const status = {
      PENDING: "pending",
      OVERDUE: "overdue",
      RECEIVED: "paid",
      CONFIRMED: "paid",
      REFUNDED: "refunded",
    } as const;
    return {
      id: row.id,
      status: status[row.status],
      method: row.method,
      valueCents: row.valueCents,
      dueDate: row.dueDate,
      invoiceUrl: `https://cobranca.invalid/i/${row.id}`,
    };
  }

  private chargeFor(subscription: FakeSubscription, dueDate: string): FakeCharge {
    const row: FakeCharge = {
      id: this.next("pay"),
      subscriptionId: subscription.id,
      valueCents: subscription.valueCents,
      method: subscription.method,
      dueDate,
      status: "PENDING",
    };
    this.charges.set(row.id, row);
    return row;
  }

  async ensureCustomer(payer: Payer): Promise<BillingResult<{ customerId: string }>> {
    const failed = this.failure("ensureCustomer", payer.firmId);
    if (failed) return failed;
    const document = digits(payer.document);
    if (!documentOk(document)) return { ok: false, code: "document_invalid" };
    const found =
      [...this.customers.values()].find((row) => row.firmId === payer.firmId) ??
      [...this.customers.values()].find((row) => row.document === document);
    if (found) {
      found.firmId = payer.firmId;
      return { ok: true, customerId: found.id };
    }
    const id = this.next("cus");
    this.customers.set(id, { id, firmId: payer.firmId, document, name: payer.name });
    return { ok: true, customerId: id };
  }

  async startSubscription(
    input: SubscriptionStart,
  ): Promise<BillingResult<{ subscriptionId: string; adopted: boolean; charge: Charge | null; pix: PixCode | null }>> {
    const failed = this.failure("startSubscription", input.customerId);
    if (failed) return failed;
    if (!this.customers.has(input.customerId)) return { ok: false, code: "not_found" };
    if (!Number.isInteger(input.valueCents) || input.valueCents <= 0)
      return { ok: false, code: "refused", detail: "value" };
    if (input.method === "pix" && !this.pix) return { ok: false, code: "refused", detail: "pix_key_missing" };
    let subscription = [...this.subscriptions.values()].find(
      (row) => row.live && row.customerId === input.customerId && row.reference === input.reference,
    );
    const adopted = subscription !== undefined;
    if (!subscription) {
      subscription = {
        id: this.next("sub"),
        customerId: input.customerId,
        valueCents: input.valueCents,
        cycle: input.cycle,
        method: input.method,
        description: input.description,
        reference: input.reference,
        live: true,
        endDate: null,
      };
      this.subscriptions.set(subscription.id, subscription);
      this.chargeFor(subscription, input.firstDue);
    }
    const open = await this.openCharge(subscription.id);
    const charge = open.ok ? open.charge : null;
    const pix =
      charge && input.method === "pix" ? (((await this.pixCode(charge.id)) as { pix?: PixCode }).pix ?? null) : null;
    return { ok: true, subscriptionId: subscription.id, adopted, charge, pix };
  }

  async openCharge(subscriptionId: string): Promise<BillingResult<{ charge: Charge | null }>> {
    if (!this.subscriptions.has(subscriptionId)) return { ok: false, code: "not_found" };
    const of = [...this.charges.values()].filter((row) => row.subscriptionId === subscriptionId);
    for (const status of ["OVERDUE", "PENDING"] as const) {
      const row = of.filter((item) => item.status === status).sort((a, b) => a.dueDate.localeCompare(b.dueDate))[0];
      if (row) return { ok: true, charge: this.charge(row) };
    }
    return { ok: true, charge: null };
  }

  async pixCode(chargeId: string): Promise<BillingResult<{ pix: PixCode | null }>> {
    const failed = this.failure("pixCode", chargeId);
    if (failed) return failed;
    const row = this.charges.get(chargeId);
    if (!row) return { ok: false, code: "not_found" };
    if (row.method !== "pix" || (row.status !== "PENDING" && row.status !== "OVERDUE")) return { ok: true, pix: null };
    return {
      ok: true,
      pix: {
        chargeId,
        image: PIXEL,
        copyPaste: `00020101021226820014br.gov.bcb.pix2560cobranca.invalid/${chargeId}5204000053039865802BR6304ABCD`,
        expiresAt: `${addCycle(row.dueDate, "yearly")}T23:59:59-03:00`,
      },
    };
  }

  async changeValue(subscriptionId: string, valueCents: number, description: string): Promise<BillingResult> {
    const failed = this.failure("changeValue", subscriptionId);
    if (failed) return failed;
    const subscription = this.subscriptions.get(subscriptionId);
    if (!subscription?.live) return { ok: false, code: "not_found" };
    if (!Number.isInteger(valueCents) || valueCents <= 0) return { ok: false, code: "refused", detail: "value" };
    subscription.valueCents = valueCents;
    subscription.description = description;
    for (const row of this.charges.values())
      if (row.subscriptionId === subscriptionId && row.status === "PENDING") row.valueCents = valueCents;
    return { ok: true };
  }

  async endOn(subscriptionId: string, lastDay: string | null): Promise<BillingResult> {
    const failed = this.failure("endOn", subscriptionId);
    if (failed) return failed;
    const subscription = this.subscriptions.get(subscriptionId);
    if (!subscription?.live) return { ok: false, code: "not_found" };
    subscription.endDate = lastDay;
    return { ok: true };
  }

  async cancel(subscriptionId: string): Promise<BillingResult> {
    const failed = this.failure("cancel", subscriptionId);
    if (failed) return failed;
    const subscription = this.subscriptions.get(subscriptionId);
    if (subscription) {
      subscription.live = false;
      for (const [id, row] of this.charges)
        if (row.subscriptionId === subscriptionId && (row.status === "PENDING" || row.status === "OVERDUE"))
          this.charges.delete(id);
    }
    return { ok: true };
  }

  async pixAvailable(): Promise<boolean> {
    return this.pix;
  }

  // ---------- what happens at the provider, as its webhook says it ----------

  private paymentBody(event: string, row: FakeCharge, paidOn: string | null): Record<string, unknown> {
    const subscription = this.subscriptions.get(row.subscriptionId);
    return {
      id: this.next("evt"),
      event,
      dateCreated: `${paidOn ?? row.dueDate} 12:00:00`,
      payment: {
        object: "payment",
        id: row.id,
        customer: subscription?.customerId ?? null,
        subscription: row.subscriptionId,
        value: toReais(row.valueCents),
        billingType: row.method === "pix" ? "PIX" : "CREDIT_CARD",
        status: row.status,
        dueDate: row.dueDate,
        originalDueDate: row.dueDate,
        paymentDate: paidOn,
        clientPaymentDate: paidOn,
        confirmedDate: paidOn,
        invoiceUrl: `https://cobranca.invalid/i/${row.id}`,
        externalReference: subscription?.reference ?? null,
        deleted: false,
      },
    };
  }

  /** The charge is paid on that day: Pix is received at once, a card is confirmed. Null for no such open charge. */
  pay(chargeId: string, paidOn: string): Record<string, unknown> | null {
    const row = this.charges.get(chargeId);
    if (!row || (row.status !== "PENDING" && row.status !== "OVERDUE")) return null;
    row.status = row.method === "pix" ? "RECEIVED" : "CONFIRMED";
    return this.paymentBody(row.method === "pix" ? "PAYMENT_RECEIVED" : "PAYMENT_CONFIRMED", row, paidOn);
  }

  /** The charge passed its day unpaid (or the card was refused). */
  overdue(chargeId: string): Record<string, unknown> | null {
    const row = this.charges.get(chargeId);
    if (!row || row.status !== "PENDING") return null;
    row.status = "OVERDUE";
    return this.paymentBody("PAYMENT_OVERDUE", row, null);
  }

  /** The paid charge was given back. */
  refund(chargeId: string): Record<string, unknown> | null {
    const row = this.charges.get(chargeId);
    if (!row || (row.status !== "RECEIVED" && row.status !== "CONFIRMED")) return null;
    row.status = "REFUNDED";
    return this.paymentBody("PAYMENT_REFUNDED", row, null);
  }

  /** The provider made the next cycle's charge (it makes them as the cycle comes, never all at once). */
  renew(subscriptionId: string): Charge | null {
    const subscription = this.subscriptions.get(subscriptionId);
    if (!subscription?.live) return null;
    const last = [...this.charges.values()]
      .filter((row) => row.subscriptionId === subscriptionId)
      .sort((a, b) => b.dueDate.localeCompare(a.dueDate))[0];
    if (!last) return null;
    const due = addCycle(last.dueDate, subscription.cycle);
    if (subscription.endDate && due > subscription.endDate) return null;
    return this.charge(this.chargeFor(subscription, due));
  }

  /** The subscription was removed at the provider (by OneJur's `cancel` or in the panel). */
  deleted(subscriptionId: string): Record<string, unknown> | null {
    const subscription = this.subscriptions.get(subscriptionId);
    if (!subscription) return null;
    subscription.live = false;
    return {
      id: this.next("evt"),
      event: "SUBSCRIPTION_DELETED",
      dateCreated: "2099-01-01 12:00:00",
      subscription: {
        object: "subscription",
        id: subscription.id,
        customer: subscription.customerId,
        value: toReais(subscription.valueCents),
        externalReference: subscription.reference,
        deleted: true,
      },
    };
  }
}
