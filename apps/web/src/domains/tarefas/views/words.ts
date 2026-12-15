// The words of the tasks and the procedures (POPs)'s screens, from the tarefas domain's catalog, said on the server.
import { withBrand } from "@onejur/content";
import { fill } from "../../../infra/catalog.ts";
import messages from "../messages.pt-BR.json" with { type: "json" };

export type TarefasKey = keyof typeof messages;

export function t(key: TarefasKey, values?: Readonly<Record<string, string | number>>): string {
  return fill(messages[key], values);
}

/** Whether the catalog has words for a key built from data (a kind, a state, a refusal's code). */
export function has(key: string): key is TarefasKey {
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

/**
 * The words an island draws, by the heads of their keys ("panel.", "error."): every line of the catalog under them, the
 * product's name in place and their other {names} left for the island, so no island carries the whole catalog.
 */
export function islandWords(heads: readonly string[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, text] of Object.entries(messages)) {
    if (heads.some((head) => key.startsWith(head))) out[key] = withBrand(text);
  }
  return out;
}
