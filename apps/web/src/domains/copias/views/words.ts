// The words of the copies' console, from the domain's catalog, said on the server (the islands get their words as props).
import { fill } from "../../../infra/catalog.ts";
import messages from "../messages.pt-BR.json" with { type: "json" };

export type CopiasKey = keyof typeof messages;

export function t(key: CopiasKey, values?: Readonly<Record<string, string | number>>): string {
  return fill(messages[key], values);
}

/** Whether the catalog has words for a key built from data. */
export function has(key: string): key is CopiasKey {
  return key in messages;
}

/** The words of a refusal's code, or the general ones. */
export function refusal(code: string): string {
  const key = `error.${code}`;
  return has(key) ? t(key) : t("error.failed");
}

/** The codes any act of the operator may answer, and the ones of this console. */
export function refusals(): Record<string, string> {
  return Object.fromEntries(
    ["in_visit", "no_session", "not_operator", "invalid", "backup_not_found", "link_unavailable"].map((code) => [
      code,
      refusal(code),
    ]),
  );
}
