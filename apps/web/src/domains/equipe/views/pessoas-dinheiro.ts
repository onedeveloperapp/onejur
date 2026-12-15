// Money as the payroll's screens say and take it: cents from the database (a bigint comes as text) to "R$ 4.800,00",
// and what a person typed ("4.800,00", "4800", "4800.5") to cents, or null when it is no value. Pure.
import { LOCALE } from "@onejur/content";

const BRL = new Intl.NumberFormat(LOCALE, { style: "currency", currency: "BRL" });
const PLAIN = new Intl.NumberFormat(LOCALE, { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** Cents as a value of money, or "" when there is none. */
export function moneyOf(cents: number | string | null | undefined): string {
  if (cents === null || cents === undefined || cents === "") return "";
  const value = Number(cents);
  return Number.isFinite(value) ? BRL.format(value / 100) : "";
}

/** Cents as a person types them back, with no symbol: "4.800,00". */
export function typedOf(cents: number | string | null | undefined): string {
  if (cents === null || cents === undefined || cents === "") return "";
  const value = Number(cents);
  return Number.isFinite(value) ? PLAIN.format(value / 100) : "";
}

/** What a person typed, in cents; null when it is no value of money. */
export function centsFromTyped(typed: string): number | null {
  const clean = typed.replace(/[R$\s]/gu, "");
  if (!/^\d{1,3}(\.\d{3})*(,\d{1,2})?$|^\d+([.,]\d{1,2})?$/u.test(clean)) return null;
  const normal = clean.includes(",") ? clean.replace(/\./gu, "").replace(",", ".") : clean;
  const value = Math.round(Number(normal) * 100);
  return Number.isFinite(value) && value >= 0 ? value : null;
}
