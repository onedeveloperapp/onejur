// The words of the public site, from the site domain's catalog, said on the server: the HTML carries the words, never
// a key nor the catalog (docs/PLANO.md 4.6).
import { fill } from "../../../infra/catalog.ts";
import messages from "../messages.pt-BR.json" with { type: "json" };

export type SiteKey = keyof typeof messages;

export function t(key: SiteKey, values?: Readonly<Record<string, string | number>>): string {
  return fill(messages[key], values);
}

/** Whether the catalog has words for a key built from data. */
export function has(key: string): key is SiteKey {
  return key in messages;
}

/** The words of a refusal's code, or the general ones when the code has none. */
export function refusal(code: string): string {
  const key = `error.${code}`;
  return has(key) ? t(key) : t("error.failed");
}
