// The words of the day's screens (the Hoje, the work of OneJur, the decisions), from the trabalho domain's catalog,
// said on the server.
import { fill } from "../../../infra/catalog.ts";
import messages from "../messages.pt-BR.json" with { type: "json" };

export type TrabalhoKey = keyof typeof messages;

export function t(key: TrabalhoKey, values?: Readonly<Record<string, string | number>>): string {
  return fill(messages[key], values);
}

/** Whether the catalog has words for a key built from data (a kind, a family, a refusal's code). */
export function has(key: string): key is TrabalhoKey {
  return key in messages;
}

/** The words of a refusal's code, or the general ones when the code has none. */
export function refusal(code: string): string {
  const key = `error.${code}`;
  return has(key) ? t(key) : t("error.failed");
}
