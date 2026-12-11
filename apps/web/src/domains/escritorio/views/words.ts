// The words of the subscription's screens, from the escritorio domain's catalog, said on the server; the money and the
// days as a person in Brazil reads them.
import { fill } from "../../../infra/catalog.ts";
import messages from "../messages.pt-BR.json" with { type: "json" };
import { LOCALE } from "@onejur/content";

export type EscritorioKey = keyof typeof messages;

export function t(key: EscritorioKey, values?: Readonly<Record<string, string | number>>): string {
  return fill(messages[key], values);
}

/** Whether the catalog has words for a key built from data (a plan's limit). */
export function has(key: string): key is EscritorioKey {
  return key in messages;
}

/** The words of a refusal's code, or the general ones when the code has none. */
export function refusal(code: string): string {
  const key = `error.${code}` as EscritorioKey;
  return key in messages ? t(key) : t("error.failed");
}

/** The codes any command may answer whatever it does: a support visit, a session that ended, a firm left, a bad form. */
const ANY_COMMAND = ["in_visit", "no_session", "no_firm", "invalid", "not_allowed", "factor_due"] as const;

/** The words of the codes a screen's acts may be refused with, the ones every command may answer included. */
export function refusals(codes: readonly string[] = []): Record<string, string> {
  return Object.fromEntries([...ANY_COMMAND, ...codes].map((code) => [code, refusal(code)]));
}

const MONEY = new Intl.NumberFormat(LOCALE, { style: "currency", currency: "BRL" });

/** "R$ 199,00". */
export function money(cents: number): string {
  return MONEY.format(cents / 100).replace(/\u00a0/gu, " ");
}

const DATE = new Intl.DateTimeFormat(LOCALE, {
  timeZone: "America/Sao_Paulo",
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
});

/** "10/01/2027": a calendar day (YYYY-MM-DD) as written, or an instant as its day in Brasília. */
export function day(value: string): string {
  if (/^\d{4}-\d{2}-\d{2}$/u.test(value)) {
    const [y, m, d] = value.split("-");
    return `${d}/${m}/${y}`;
  }
  return DATE.format(new Date(value));
}

/**
 * The last day a plan holds, from the instant it ends: a plan that ends at the start of 10/01 in Brasília holds until
 * 09/01, said so.
 */
export function lastDay(end: string): string {
  return DATE.format(new Date(new Date(end).getTime() - 1));
}

const MOMENT = new Intl.DateTimeFormat(LOCALE, {
  timeZone: "America/Sao_Paulo",
  day: "2-digit",
  month: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
});

/** "11/12, 14:30", an instant in Brasília. */
export function moment(value: string): string {
  return MOMENT.format(new Date(value));
}
