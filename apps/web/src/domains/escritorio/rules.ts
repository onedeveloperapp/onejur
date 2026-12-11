// The pure rules of OneJur's own subscription (parity ID-049 to ID-055): the choices a form offers, the day the provider
// stops renewing a cancelled subscription, and what a provider's refusal is called on a screen.
import type { BillingCode } from "@onejur/billing";

export const CYCLES = ["monthly", "yearly"] as const;
export type Cycle = (typeof CYCLES)[number];

export const METHODS = ["pix", "credit_card"] as const;
export type Method = (typeof METHODS)[number];

/** Why a firm cancels (the database holds the same list). */
export const CANCEL_REASONS = ["price", "not_using", "missing_feature", "switching", "closing", "other"] as const;
export type CancelReason = (typeof CANCEL_REASONS)[number];

/**
 * The last day a charge may fall due when the firm cancels: the day before its paid time ends, which is the next
 * charge's own due day, so the provider makes no new charge (its endDate is the deadline for charges to be due).
 */
export function lastChargeDay(paidThrough: string): string {
  const day = new Date(`${paidThrough}T12:00:00Z`);
  day.setUTCDate(day.getUTCDate() - 1);
  return day.toISOString().slice(0, 10);
}

/** A provider's refusal as the code a screen has words for. */
export function providerRefusal(code: BillingCode): string {
  return code === "document_invalid" ? "document_invalid" : `provider_${code}`;
}

/** The price of a plan in a cycle, or null when the plan has none there. */
export function priceIn(
  plan: { monthly_cents: number | null; yearly_cents: number | null },
  cycle: Cycle,
): number | null {
  const cents = cycle === "monthly" ? plan.monthly_cents : plan.yearly_cents;
  return typeof cents === "number" && cents > 0 ? cents : null;
}

/** Today in Brasília, as YYYY-MM-DD. */
export function todayInBrasilia(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(now);
}
