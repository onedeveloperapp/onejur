// The words of the cases' screens, from the casos domain's catalog, said on the server.
import { LOCALE, withBrand } from "@onejur/content";
import { fill } from "../../../infra/catalog.ts";
import messages from "../messages.pt-BR.json" with { type: "json" };
import { formatPhoneBr } from "@onejur/fields";

export type CasosKey = keyof typeof messages;

export function t(key: CasosKey, values?: Readonly<Record<string, string | number>>): string {
  return fill(messages[key], values);
}

/** The import's words for its island: the product's name in place, its other {names} kept for the island to fill. */
export function importWords(): Record<string, string> {
  return Object.fromEntries(
    Object.entries(messages)
      .filter(([key]) => key.startsWith("import.") || key.startsWith("error."))
      .map(([key, text]) => [key, withBrand(text)]),
  );
}

/**
 * The words of the island that brings the previous system's open deadlines (parity TB-044): its own, and the import's
 * it shares with the portfolio (reading a file, choosing the columns).
 */
export function deadlinesImportWords(): Record<string, string> {
  return Object.fromEntries(
    Object.entries(messages)
      .filter(([key]) => /^(?:deadlines_import|import|error)\./u.test(key))
      .map(([key, text]) => [key, withBrand(text)]),
  );
}

/** Whether the catalog has words for a key built from data (a line's code). */
export function has(key: string): key is CasosKey {
  return key in messages;
}

/** The words of a refusal's code, or the general ones when the code has none. */
export function refusal(code: string): string {
  const key = `error.${code}` as CasosKey;
  return key in messages ? t(key) : t("error.failed");
}

const ANY_COMMAND = [
  "in_visit",
  "not_in_visit",
  "no_session",
  "no_firm",
  "invalid",
  "not_allowed",
  "factor_due",
] as const;

/** The words of the codes a screen's acts may be refused with, the ones every command may answer included. */
export function refusals(codes: readonly string[] = []): Record<string, string> {
  return Object.fromEntries([...ANY_COMMAND, ...codes].map((code) => [code, refusal(code)]));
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

/** "529.982.247-25". */
export function cpf(value: string): string {
  return value.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/u, "$1.$2.$3-$4");
}

/** A phone as people read it, "(62) 99999-0000", the country's code left out. */
export function phone(value: string): string {
  const digits = value.length >= 12 && value.startsWith("55") ? value.slice(2) : value;
  return formatPhoneBr(digits);
}

/** A CPF shown by its middle (parity CA-092): the first three and the last two digits hidden. */
export function cpfMiddle(value: string): string {
  return value.replace(/^\d{3}(\d{3})(\d{3})\d{2}$/u, "***.$1.$2-**");
}
