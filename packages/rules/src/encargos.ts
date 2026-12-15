/**
 * The fine and the interest of a bill paid late (encargos-v1; docs/PLANO.md 4.8, F10; parity FI-027): what a payment
 * paid above what the bill owed is fine and interest. A person says how much was each, when they register the payment
 * or later; with nobody saying, a fee of a case paid late is split by the case's fee contract: the contract's fine on
 * what was owed, at most what came above, and the rest as interest. One copy of the rule, pure, for the command of a
 * payment by hand and for the payment OneJur reads in the statement; what it split is said as OneJur's.
 */

export const ENCARGOS_RULE = "encargos-v1";

/** The late terms of a case's fee contract, in percent (fin.case_finance). */
export interface LateTerms {
  finePercent: number;
  interestPercent: number;
}

/**
 * How a contract splits what was paid above a bill: its fine on what was owed, at most the extra, and the rest as
 * interest; null where the contract has no late terms, nothing came above, or the contract has no interest and the
 * extra is more than its fine (what it would not explain is left for a person).
 */
export function contractSplit(
  owedCents: number,
  extraCents: number,
  terms: LateTerms | null | undefined,
): { fineCents: number; interestCents: number } | null {
  if (!terms || !(extraCents > 0) || (terms.finePercent <= 0 && terms.interestPercent <= 0)) return null;
  const fineCents = Math.min(Math.round((owedCents * terms.finePercent) / 100), extraCents);
  if (terms.interestPercent <= 0 && fineCents !== extraCents) return null;
  return { fineCents, interestCents: extraCents - fineCents };
}

/** A payment of a bill as the screens read it: what came above, and how it was split, if it was. */
export interface PaymentCharges {
  extraCents: number;
  fineCents: number;
  interestCents: number;
  splitBy: "person" | "contract" | null;
}

/** What a bill's payments paid above it: the fines, the interest, what nobody split, and whether a contract split any. */
export function lateChargesOf(payments: readonly PaymentCharges[]): {
  fineCents: number;
  interestCents: number;
  unsplitCents: number;
  byContract: boolean;
} {
  type Charges = { fineCents: number; interestCents: number; unsplitCents: number; byContract: boolean };
  return payments.reduce<Charges>(
    (sum, payment) => ({
      fineCents: sum.fineCents + payment.fineCents,
      interestCents: sum.interestCents + payment.interestCents,
      unsplitCents: sum.unsplitCents + (payment.splitBy ? 0 : payment.extraCents),
      byContract: sum.byContract || payment.splitBy === "contract",
    }),
    { fineCents: 0, interestCents: 0, unsplitCents: 0, byContract: false },
  );
}

/**
 * How a payment by hand pays a bill (FI-026): the whole rest (what came above it is fine and interest), a part (the
 * bill stays open for the rest), or a part with the rest let go as a discount. Null when the amount does not fit the
 * way said: a whole payment of less than the rest, or a part of as much as the rest.
 */
export function paymentParts(
  restCents: number,
  paidCents: number,
  way: "whole" | "part" | "discount",
): { baseCents: number; extraCents: number; discountCents: number } | null {
  if (!(restCents > 0) || !(paidCents > 0)) return null;
  if (way === "whole") {
    return paidCents >= restCents
      ? { baseCents: restCents, extraCents: paidCents - restCents, discountCents: 0 }
      : null;
  }
  if (paidCents >= restCents) return null;
  return way === "part"
    ? { baseCents: paidCents, extraCents: 0, discountCents: 0 }
    : { baseCents: paidCents, extraCents: 0, discountCents: restCents - paidCents };
}
