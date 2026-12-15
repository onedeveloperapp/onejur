// How the firm's management says a number on its screens and in its spreadsheet: money in reais from cents, a rate in
// whole percent, a day of Brasília as the person reads it.
const MONEY = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const WHOLE = new Intl.NumberFormat("pt-BR");
const DAY = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "UTC" });
const MONTH = new Intl.DateTimeFormat("pt-BR", { month: "short", year: "numeric", timeZone: "UTC" });

export const moneyOf = (cents: number): string => MONEY.format(cents / 100);
export const percentOf = (rate: number): string => `${Math.round(rate * 100)}%`;
export const wholeOf = (n: number): string => WHOLE.format(n);

/** "15/12/2026" from "2026-12-15"; the text itself when it is not a day. */
export function dayOf(day: string): string {
  const at = Date.parse(`${day.slice(0, 10)}T12:00:00Z`);
  return Number.isFinite(at) ? DAY.format(at) : day;
}

/** "dez. de 2026" from "2026-12". */
export function monthOf(month: string): string {
  const at = Date.parse(`${month.slice(0, 7)}-15T12:00:00Z`);
  return Number.isFinite(at) ? MONTH.format(at) : month;
}
