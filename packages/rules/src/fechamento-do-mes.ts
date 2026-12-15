/**
 * The closing of a month of the firm's books (`fechamento-do-mes-v1`; parity FI-072, the plan of the controladoria,
 * phase 12).
 *
 * A month closes when its list is green: no line of a statement of the month waits for a decision, every account that
 * has a statement (a bank, a card, a receiving account, a custody) has one up to the month's last day, and no client's
 * money that came in during the month waits to be set apart. Who configures the books closes a month that already
 * ended, with the second factor; OneJur closes the month before on the 25th, at 9h of Brasília, when its list is green,
 * the books were open on its last day and nobody closed or reopened it (a person's reopening is their decision, and
 * OneJur never closes that month again). A month closed refuses a person's entry and cancellation; OneJur's entries from
 * a statement still come in, and the report says how many came after it closed.
 *
 * Pure: the database counts the list (`private.finance_month_check`), this decides, and what OneJur closed is stored
 * with this rule's version.
 */

export const CLOSING_RULE = "fechamento-do-mes-v1";

/** The day of the month from which OneJur closes the month before. */
export const CLOSING_DAY = 25;

/** The list of a month, as the database counts it. */
export interface MonthCheck {
  /** Lines of the month's statements that wait for a decision. */
  lines: number;
  /** Accounts whose statements do not reach the month's last day. */
  accounts: number;
  /** A client's money that came in during the month and waits to be set apart. */
  apart: number;
}

/** A month whose list holds nothing. */
export const isGreen = (check: MonthCheck): boolean => check.lines === 0 && check.accounts === 0 && check.apart === 0;

const DAY = /^\d{4}-\d{2}-\d{2}$/u;

/** The first day of a day's month: "2026-11-01" of "2026-11-18". */
export function monthOf(day: string): string {
  if (!DAY.test(day)) throw new Error("day");
  return `${day.slice(0, 7)}-01`;
}

/** The first day of the month before a day's month. */
export function monthBefore(day: string): string {
  const [year, month] = monthOf(day).split("-").map(Number) as [number, number];
  const before = month === 1 ? { year: year - 1, month: 12 } : { year, month: month - 1 };
  return `${String(before.year).padStart(4, "0")}-${String(before.month).padStart(2, "0")}-01`;
}

/** The last day of a month, given by any day of it. */
export function lastDayOf(day: string): string {
  const [year, month] = monthOf(day).split("-").map(Number) as [number, number];
  const last = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return `${day.slice(0, 7)}-${String(last).padStart(2, "0")}`;
}

/** The month OneJur closes on a day of Brasília: the one before, from the 25th on; none before the 25th. */
export function monthOneCloses(today: string): string | null {
  if (!DAY.test(today)) return null;
  return Number(today.slice(8, 10)) >= CLOSING_DAY ? monthBefore(today) : null;
}

/** Why a person may not close a month, or null when they may. */
export type CloseRefusal = "month_open" | "not_green" | "already_closed" | "before_books";

/**
 * Whether who configures the books may close a month on a day: a month that already ended, whose books were open on
 * its last day, not closed already, and with its list green.
 */
export function personMayClose(input: {
  month: string;
  today: string;
  openedOn: string | null;
  closed: boolean;
  check: MonthCheck;
}): CloseRefusal | null {
  const month = monthOf(input.month);
  if (month >= monthOf(input.today)) return "month_open";
  if (!input.openedOn || input.openedOn > lastDayOf(month)) return "before_books";
  if (input.closed) return "already_closed";
  return isGreen(input.check) ? null : "not_green";
}

/** A firm's month as OneJur reads it on the 25th. */
export interface MonthCandidate {
  month: string;
  openedOn: string | null;
  /** Some closing of the month exists: closed now, or closed and reopened by a person. */
  touched: boolean;
  check: MonthCheck;
}

/**
 * Whether OneJur closes a firm's month on a day: only the month before, from the 25th on, with the books open on its
 * last day, a month nobody closed or reopened, and its list green.
 */
export function oneCloses(candidate: MonthCandidate, today: string): boolean {
  const due = monthOneCloses(today);
  if (!due || monthOf(candidate.month) !== due) return false;
  if (!candidate.openedOn || candidate.openedOn > lastDayOf(due)) return false;
  if (candidate.touched) return false;
  return isGreen(candidate.check);
}

/** The next run of OneJur's closing: the 25th at 9h of Brasília (12h UTC), of this month if not past, else the next. */
export function nextClosingRun(now: Date): Date {
  const brasilia = new Date(now.getTime() - 3 * 3_600_000);
  const year = brasilia.getUTCFullYear();
  const month = brasilia.getUTCMonth();
  const thisMonth = new Date(Date.UTC(year, month, CLOSING_DAY, 12));
  return thisMonth.getTime() > now.getTime() ? thisMonth : new Date(Date.UTC(year, month + 1, CLOSING_DAY, 12));
}
