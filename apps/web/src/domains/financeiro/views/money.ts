// Money as the books say it (docs/PLANO.md F10): cents in the database, reais on the screen. Pure: the islands and the
// server read the same functions.
const BRL = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

/** "R$ 1.234,56" of an amount in cents (the sign kept: an expense is negative; a zero has none, never "-R$ 0,00"). */
export function money(cents: number | bigint | string | null | undefined): string {
  const value = Number(cents ?? 0) || 0;
  return BRL.format(value / 100).replace(/\u00a0/gu, " ");
}

/**
 * The cents of an amount a person typed: "1.234,56", "1234,5", "1234.56" or "1234"; a comma is the decimal mark when
 * there is one, else a single dot with one or two digits after it. Null when it is not an amount, or is zero or less.
 */
export function centsOf(text: string): number | null {
  const plain = text.replace(/[R$\s]/gu, "");
  if (!/^[0-9.,]+$/u.test(plain)) return null;
  let whole = plain;
  let part = "";
  const comma = plain.lastIndexOf(",");
  if (comma >= 0) {
    whole = plain.slice(0, comma);
    part = plain.slice(comma + 1);
  } else {
    const dot = /\.([0-9]{1,2})$/u.exec(plain);
    if (dot && plain.indexOf(".") === plain.length - dot[0].length) {
      whole = plain.slice(0, -dot[0].length);
      part = dot[1] ?? "";
    }
  }
  // The whole part is digits, or digits grouped by thousands with dots ("1.234.567").
  if (!/^(?:[0-9]{1,3}(?:\.[0-9]{3})+|[0-9]*)$/u.test(whole)) return null;
  whole = whole.replace(/\./gu, "");
  if (!/^[0-9]{0,13}$/u.test(whole) || !/^[0-9]{0,2}$/u.test(part)) return null;
  const cents = Number(whole || "0") * 100 + Number(part.padEnd(2, "0") || "0");
  return cents > 0 ? cents : null;
}

/** The levels a person reads the books at (FI-001), from nothing to configuring them. */
export const BOOK_LEVELS = ["none", "costs", "view", "operate", "configure"] as const;
export type BookLevel = (typeof BOOK_LEVELS)[number];

export const readsBooks = (level: string | null | undefined): boolean =>
  level === "view" || level === "operate" || level === "configure";
export const operatesBooks = (level: string | null | undefined): boolean =>
  level === "operate" || level === "configure";
export const configuresBooks = (level: string | null | undefined): boolean => level === "configure";
