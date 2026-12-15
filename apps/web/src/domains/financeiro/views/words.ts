// The words of the books (docs/PLANO.md F10), from the financeiro domain's catalog, said on the server; an island gets
// from the server the text it shows, with the product's name in place.
import { withBrand } from "@onejur/content";
import { fill } from "../../../infra/catalog.ts";
import messages from "../messages.pt-BR.json" with { type: "json" };

export type FinanceiroKey = keyof typeof messages;

export function t(key: FinanceiroKey, values?: Readonly<Record<string, string | number>>): string {
  return fill(messages[key], values);
}

/** Whether the catalog has words for a key built from data (a kind, a level, a refusal's code). */
export function has(key: string): key is FinanceiroKey {
  return key in messages;
}

/** The words of a refusal's code, or the general ones when the code has none. */
export function refusal(code: string): string {
  const key = `error.${code}`;
  return has(key) ? t(key) : t("error.failed");
}

/** Every refusal's words, for an island that says a command's code beside the field. */
export function refusals(): Record<string, string> {
  return Object.fromEntries(
    Object.keys(messages)
      .filter((key) => key.startsWith("error."))
      .map((key) => [key.slice("error.".length), withBrand(messages[key as FinanceiroKey])]),
  );
}

/** A text for an island, by a key built from data: the product's name in place, its other {names} left for the island. */
export function template(key: string): string | null {
  return has(key) ? withBrand(messages[key]) : null;
}
