/**
 * How old a case of the stock is at its step, and whether it stagnated there (`estoque-v1`, phase 1 of the plan of the
 * controladoria; carried as it was from ONE's `stock.ts`, parity TR-054). Pure: the days and the limits come in, never
 * read from a clock or a table of its own.
 *
 * - The days at a step are counted in the days of Brasília, from the day the case reached the step to today: a case
 *   that reached it today has 0 days, one that reached it yesterday 1.
 * - A case stagnated when it is at a step for more days than the limit of that step (the platform's setting
 *   `controladoria.stagnant_days`, else the proposal below). A step with no limit never stagnates; a case whose step
 *   has no day it was reached is no age.
 *
 * The control of the cases groups the cases the database counts by the day each reached its step, and this rule says
 * their age and which stagnated; a list of the stagnant ones asks for the cases that reached the step before the day
 * `stagnantBefore` gives, so the count and the list are one rule.
 */

export const STOCK_RULE_VERSION = "estoque-v1";

/** The steps of a case's way that a case in progress may be at (the steps of `caso-v1`, but the closed one). */
export const STOCK_STEPS = [
  "intake",
  "documents",
  "signature",
  "drafting",
  "filing",
  "hearing",
  "judgment",
  "payment",
] as const;
export type StockStep = (typeof STOCK_STEPS)[number];

/** The limits the platform proposes: the setting's, while nobody has changed it. Data, and a first proposal. */
export const STAGNANT_DAYS: Record<StockStep, number> = {
  intake: 7,
  documents: 15,
  signature: 15,
  drafting: 15,
  filing: 15,
  hearing: 120,
  judgment: 120,
  payment: 90,
};

const DAY = /^(\d{4})-(\d{2})-(\d{2})$/;

/** A day of the calendar as a count of days, or null when it is not one. */
function dayNumber(day: string): number | null {
  const match = DAY.exec(day);
  if (!match) return null;
  const at = Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  const back = new Date(at);
  if (back.getUTCMonth() !== Number(match[2]) - 1 || back.getUTCDate() !== Number(match[3])) return null;
  return at / 86_400_000;
}

const BRASILIA = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/Sao_Paulo",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** The day of Brasília a moment falls on ("YYYY-MM-DD"), or null when it is not a moment. */
export function brasiliaDay(moment: string | null | undefined): string | null {
  if (!moment) return null;
  const at = Date.parse(moment);
  return Number.isFinite(at) ? BRASILIA.format(at) : null;
}

/** The days between the day a case reached its step (a day of Brasília) and `today`; never fewer than none. */
export function daysSince(reached: string | null | undefined, today: string): number | null {
  const from = reached ? dayNumber(reached) : null;
  const to = dayNumber(today);
  if (from === null || to === null) return null;
  return Math.max(to - from, 0);
}

/** The days a case is at its step on `today` (a day of Brasília); null when it has no day it reached the step. */
export function stepDays(since: string | null | undefined, today: string): number | null {
  return daysSince(brasiliaDay(since), today);
}

/** Whether a case at `step` for `days` stagnated under `limits` (the setting's, else the platform's proposal). */
export function isStagnant(
  step: string | null | undefined,
  days: number | null | undefined,
  limits: Partial<Record<string, number>> = STAGNANT_DAYS,
): boolean {
  if (!step || days === null || days === undefined) return false;
  const limit = limits[step];
  return typeof limit === "number" && Number.isFinite(limit) && days > limit;
}

/**
 * The first day a case may have reached `step` and not be stagnant on `today`: a case that reached the step on an
 * earlier day stagnated (the same rule as `isStagnant`). Null for a step with no limit, or a day that is not one.
 */
export function stagnantBefore(
  step: string | null | undefined,
  today: string,
  limits: Partial<Record<string, number>> = STAGNANT_DAYS,
): string | null {
  if (!step) return null;
  const limit = limits[step];
  const to = dayNumber(today);
  if (typeof limit !== "number" || !Number.isFinite(limit) || to === null) return null;
  return new Date((to - Math.floor(limit)) * 86_400_000).toISOString().slice(0, 10);
}
