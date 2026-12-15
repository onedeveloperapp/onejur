/**
 * A case's fees as bills to receive (docs/PLANO.md F10; parity FI-043 to FI-047). Pure: the backend runs each rule and
 * stores what it decided with the rule's version; OneJur writes the firm's bills, it never charges anybody (the line
 * of the money).
 *
 * - `honorarios-v1`: the fees a signed contract (or a person) gives a case become its bills once: the entry due a week
 *   later, each installment a month apart, and the monthly fee from the month after, as many months as it says.
 * - `exito-v1`: the success fee of an alvará received is the case's percent of what arrived (a settlement's percent
 *   when the lawsuit was settled), never under the case's minimum, once per alvará.
 * - `honorario-por-ato-v1`: a hearing held, or an appeal the firm makes for the client, owes the case's fee per act,
 *   once per act; never for an act before the books' first day, nor a hearing of the lawsuit's history read from a
 *   publication of before the case came (FI-A13).
 * - The contract's fine and interest on a late fee are said, never written as a bill (FI-047): the fine once, the
 *   interest by the days, thirty to a month, over what is still owed.
 */

export const FEES_RULE = "honorarios-v1";
export const SUCCESS_RULE = "exito-v1";
export const ACT_FEE_RULE = "honorario-por-ato-v1";

const whole = (value: number): number => (Number.isFinite(value) ? Math.max(Math.trunc(value), 0) : 0);

/** A day, YYYY-MM-DD, moved by days or by months (the month's last day when the day does not exist in it). */
export function addDays(day: string, days: number): string {
  const [year, month, date] = day.split("-").map(Number);
  return new Date(Date.UTC(year!, month! - 1, date! + days)).toISOString().slice(0, 10);
}

export function addMonths(day: string, months: number): string {
  const [year, month, date] = day.split("-").map(Number);
  const last = new Date(Date.UTC(year!, month! - 1 + months + 1, 0)).getUTCDate();
  return new Date(Date.UTC(year!, month! - 1 + months, Math.min(date!, last))).toISOString().slice(0, 10);
}

export type CaseFees = {
  entryCents: number;
  installments: number;
  installmentCents: number;
  monthlyCents: number;
  monthlyMonths: number;
};

export type FeeBill = {
  /** What the bill is, unique within the case: `entrada`, `parcela:3`, `mensalidade:2`. */
  key: string;
  what: "entrada" | "parcela" | "mensalidade";
  cents: number;
  dueOn: string;
  competenceOn: string;
  index: number | null;
  total: number | null;
};

/** The bills a case's fees write, from the day they are written (`honorarios-v1`). */
export function feeBills(fees: CaseFees, today: string): { rule: typeof FEES_RULE; bills: FeeBill[] } {
  const bills: FeeBill[] = [];
  const entry = whole(fees.entryCents);
  if (entry > 0) {
    const due = addDays(today, 7);
    bills.push({
      key: "entrada",
      what: "entrada",
      cents: entry,
      dueOn: due,
      competenceOn: due,
      index: null,
      total: null,
    });
  }
  const installments = whole(fees.installments);
  if (installments > 0 && whole(fees.installmentCents) > 0) {
    for (let turn = 1; turn <= installments; turn += 1) {
      const due = addMonths(today, turn);
      bills.push({
        key: `parcela:${turn}`,
        what: "parcela",
        cents: whole(fees.installmentCents),
        dueOn: due,
        competenceOn: due,
        index: turn,
        total: installments,
      });
    }
  }
  const months = whole(fees.monthlyMonths);
  if (months > 0 && whole(fees.monthlyCents) > 0) {
    for (let turn = 1; turn <= months; turn += 1) {
      const due = addMonths(today, turn);
      bills.push({
        key: `mensalidade:${turn}`,
        what: "mensalidade",
        cents: whole(fees.monthlyCents),
        dueOn: due,
        competenceOn: due,
        index: turn,
        total: months,
      });
    }
  }
  return { rule: FEES_RULE, bills };
}

export type SuccessInput = {
  receivedCents: number;
  successPercent: number;
  successMinCents: number;
  settlementPercent: number | null;
  /** The lawsuit was settled: the settlement's percent, when the case has one. */
  settlement: boolean;
};

/** The success fee of an alvará received (`exito-v1`): 0 when the case charges none. */
export function successFee(input: SuccessInput): { rule: typeof SUCCESS_RULE; cents: number; percent: number } {
  const percent =
    input.settlement && input.settlementPercent !== null && input.settlementPercent >= 0
      ? input.settlementPercent
      : Math.max(input.successPercent, 0);
  const received = whole(input.receivedCents);
  if (percent <= 0 || received <= 0) return { rule: SUCCESS_RULE, cents: 0, percent };
  return {
    rule: SUCCESS_RULE,
    cents: Math.max(Math.round((received * percent) / 100), whole(input.successMinCents)),
    percent,
  };
}

export type ActInput = {
  act: "hearing" | "appeal";
  hearingCents: number;
  appealCents: number;
  /** The day of the act, YYYY-MM-DD. */
  actOn: string;
  /** The books' first day; null while they are closed. */
  booksOpenedOn: string | null;
  /** A hearing of the lawsuit's history, read from a publication of before the case came. */
  fromHistory: boolean;
};

export type ActFee =
  | { rule: typeof ACT_FEE_RULE; owed: true; cents: number }
  | { rule: typeof ACT_FEE_RULE; owed: false; why: "no_fee" | "books_closed" | "before_books" | "history" };

/** Whether an act owes the case's fee per act, and how much (`honorario-por-ato-v1`). */
export function actFee(input: ActInput): ActFee {
  const cents = whole(input.act === "hearing" ? input.hearingCents : input.appealCents);
  if (cents <= 0) return { rule: ACT_FEE_RULE, owed: false, why: "no_fee" };
  if (!input.booksOpenedOn) return { rule: ACT_FEE_RULE, owed: false, why: "books_closed" };
  if (input.actOn < input.booksOpenedOn) return { rule: ACT_FEE_RULE, owed: false, why: "before_books" };
  if (input.act === "hearing" && input.fromHistory) return { rule: ACT_FEE_RULE, owed: false, why: "history" };
  return { rule: ACT_FEE_RULE, owed: true, cents };
}

/**
 * What a late fee asks today by the contract (FI-047): the fine once and the interest by the days late, thirty to a
 * month, over what is still owed. Said beside the bill, never written as one.
 */
export function lateCharge(
  restCents: number,
  dueOn: string,
  today: string,
  finePercent: number,
  interestPercent: number,
): { days: number; fineCents: number; interestCents: number; totalCents: number } {
  const days = Math.max(
    0,
    Math.round((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${dueOn}T00:00:00Z`)) / 86_400_000),
  );
  const rest = whole(restCents);
  if (days === 0 || rest <= 0) return { days, fineCents: 0, interestCents: 0, totalCents: rest };
  const fineCents = Math.round((rest * Math.max(finePercent, 0)) / 100);
  const interestCents = Math.round((rest * Math.max(interestPercent, 0) * days) / 100 / 30);
  return { days, fineCents, interestCents, totalCents: rest + fineCents + interestCents };
}
