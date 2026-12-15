// The words of the firm management (the numbers, the control and the goals, the weekly summary)'s screens, from the gestao domain's catalog, said on the server.
import { withBrand } from "@onejur/content";
import { fill } from "../../../infra/catalog.ts";
import messages from "../messages.pt-BR.json" with { type: "json" };

export type GestaoKey = keyof typeof messages;

export function t(key: GestaoKey, values?: Readonly<Record<string, string | number>>): string {
  return fill(messages[key], values);
}

/** Whether the catalog has words for a key built from data (a kind, a state, a refusal's code). */
export function has(key: string): key is GestaoKey {
  return key in messages;
}

/** A key built from data that the catalog lacks is an error, never a key on screen (the summary's words, the steps). */
export function say(key: string, values?: Readonly<Record<string, string | number>>): string {
  if (!has(key)) throw new Error(`catalog_key_missing:gestao.${key}`);
  return t(key, values);
}

/** The words of a refusal's code, or the general ones when the code has none. */
export function refusal(code: string): string {
  const key = `error.${code}`;
  return has(key) ? t(key) : t("error.failed");
}

/** A text for an island, by a key built from data: the product's name in place, its other {names} left for the island. */
export function template(key: string): string | null {
  return has(key) ? withBrand(messages[key]) : null;
}
