// The words of the team's (the people, the payroll, the hiring)'s screens, from the equipe domain's catalog, said on the server.
import { withBrand } from "@onejur/content";
import { fill } from "../../../infra/catalog.ts";
import messages from "../messages.pt-BR.json" with { type: "json" };

export type EquipeKey = keyof typeof messages;

export function t(key: EquipeKey, values?: Readonly<Record<string, string | number>>): string {
  return fill(messages[key], values);
}

/** Whether the catalog has words for a key built from data (a kind, a state, a refusal's code). */
export function has(key: string): key is EquipeKey {
  return key in messages;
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
