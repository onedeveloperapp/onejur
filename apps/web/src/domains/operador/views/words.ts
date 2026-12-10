// The words of the operator's console, from its catalog, said on the server.
import { fill } from "../../../infra/catalog.ts";
import messages from "../messages.pt-BR.json" with { type: "json" };

export type OperadorKey = keyof typeof messages;

export function t(key: OperadorKey, values?: Readonly<Record<string, string | number>>): string {
  return fill(messages[key], values);
}

/** The words of a refusal's code, or the general ones. */
export function refusal(code: string): string {
  const key = `error.${code}` as OperadorKey;
  return key in messages ? t(key) : t("error.failed");
}
