// The words of the door's screens, from the identity domain's catalog, said on the server.
import { fill } from "../../../infra/catalog.ts";
import messages from "../messages.pt-BR.json" with { type: "json" };

export type IdentidadeKey = keyof typeof messages;

export function t(key: IdentidadeKey, values?: Readonly<Record<string, string | number>>): string {
  return fill(messages[key], values);
}

/** The words of a refusal's code, or the general ones when the code has none. */
export function refusal(code: string): string {
  const key = `error.${code}` as IdentidadeKey;
  return key in messages ? t(key) : t("error.failed");
}
