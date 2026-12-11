// The reads of the firm's own subscription (parity ID-055, ID-057): one transaction, the viewer and api.billing_view
// pipelined; the Pix code of an open charge comes from the provider, with no transaction.
import type { PixCode } from "@onejur/billing";
import { fakeBilling, providerFor } from "../../infra/billing.ts";
import { read, type Claims, type Viewer } from "../../infra/db.ts";
import type { Cycle, Method } from "./rules.ts";

export interface PlanNow {
  key: string;
  name: string;
  source: "founding" | "courtesy" | "subscription";
  limits: Record<string, unknown>;
  valid_until: string | null;
  grace_until: string | null;
}

export interface SubscriptionNow {
  id: string;
  plan_key: string;
  plan_name: string;
  cycle: Cycle;
  method: Method;
  value_cents: number;
  status: "checkout" | "active" | "past_due";
  /** The operator suspended it (parity OP-032): the firm holds no plan by it. */
  suspended: boolean;
  first_due: string;
  paid_through: string | null;
  plan_end: string | null;
  cancel_at: string | null;
  checkout_expires_at: string | null;
  created_at: string;
  provider: "asaas" | "fake";
  provider_subscription_id: string | null;
  /** The coupon it took while its discount runs (D6), else null. */
  coupon: CouponNow | null;
}

export interface CouponNow {
  code: string;
  /** The plan's price without the coupon, which comes back when the discount ends. */
  list_cents: number;
  /** The discounted charges still to come: null for every one, 0 for none (the plan's price from the next charge). */
  charges_left: number | null;
}

/** A coupon tried at the checkout (D6): what it takes off, for how many charges, and each plan's price with it. */
export interface CouponCheck {
  code: string;
  percent: number | null;
  amount_cents: number | null;
  charges: number | null;
  plans: { key: string; monthly_cents: number | null; yearly_cents: number | null }[];
}

export interface Charge {
  id: string;
  provider_charge_id?: string;
  value_cents: number;
  due_date: string;
  /** canceled: unpaid when its subscription ended, so cancelled at the provider with it (said by billing_view). */
  status: "pending" | "paid" | "overdue" | "refunded" | "chargeback" | "canceled";
  method: Method | null;
  paid_on?: string | null;
  invoice_url: string | null;
}

export interface PlanOnSale {
  key: string;
  name: string;
  monthly_cents: number | null;
  yearly_cents: number | null;
  limits: Record<string, unknown>;
}

export interface BillingProfile {
  name: string;
  document: string;
  email: string;
  postal_code: string | null;
  address_number: string | null;
  phone: string | null;
}

export interface BillingView {
  can_manage: boolean;
  plan: PlanNow | null;
  subscription?: SubscriptionNow | null;
  ended?: { id: string; plan_key: string; ends_at: string } | null;
  open_charge?: Charge | null;
  invoices?: Charge[];
  profile?: BillingProfile | null;
  plans?: PlanOnSale[];
}

/** What the firm uses of its tier now (parity ID-054, IA-006): its seats, the AI's share and the month's runs. */
export interface Usage {
  people: number;
  invitations: number;
  seats_max: number | null;
  ai_share: number | null;
  ai_tasks: { task: string; name: string; runs: number; failed: number }[];
}

/**
 * The firm's plan and, for who manages it, its subscription, charges, profile and the plans on sale; with what the
 * firm uses of its tier, for everyone of the firm. One transaction.
 */
export async function readBilling(
  claims: Claims,
): Promise<{ viewer: Viewer; billing: BillingView | null; usage: Usage | null }> {
  const { viewer, results } = await read(claims, (tx) => [
    tx<{ view: BillingView }[]>`select api.billing_view() as view`,
    tx<Usage[]>`select * from api.usage_view()`,
  ]);
  return { viewer, billing: results[0][0]?.view ?? null, usage: results[1][0] ?? null };
}

/** The Pix code of a charge still open, from the provider the subscription was made with; null when it has none. */
export async function readPixCode(provider: string, chargeId: string): Promise<PixCode | null> {
  const answer = await providerFor(provider).pixCode(chargeId);
  return answer.ok ? answer.pix : null;
}

/**
 * Whether what the person would do at the provider can be played here (BILLING_FAKE=1): only for a subscription made
 * with the provider in memory, on a machine that allows it. Its invoices then point nowhere and are not offered.
 */
export function billingSimulated(provider: string): boolean {
  return provider === "fake" && fakeBilling() !== null;
}

/** A module of OneJur for the firm (parity ID-044, PX-007): what it covers, whether it is out and since when the firm has it. */
export interface FirmModuleLine {
  key: string;
  name: string;
  covers: string | null;
  state: "available" | "coming_soon";
  given_at: Date | null;
}

export async function readModules(claims: Claims): Promise<{ viewer: Viewer; modules: readonly FirmModuleLine[] }> {
  const { viewer, results } = await read(
    claims,
    (tx) => [tx<FirmModuleLine[]>`select * from api.my_modules()`] as const,
  );
  return { viewer, modules: results[0] };
}
