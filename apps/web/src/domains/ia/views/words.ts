// The words of the AI domain's screens (what OneJur decides alone, the answers that wait), from its catalog, said on
// the server.
import { fill } from "../../../infra/catalog.ts";
import messages from "../messages.pt-BR.json" with { type: "json" };

export type IaKey = keyof typeof messages;

export function t(key: IaKey, values?: Readonly<Record<string, string | number>>): string {
  return fill(messages[key], values);
}

/** Whether the catalog has words for a key built from data (a decision, a stage). */
export function has(key: string): key is IaKey {
  return key in messages;
}

/** The words of a refusal's code, or the general ones when the code has none. */
export function refusal(code: string): string {
  const key = `error.${code}` as IaKey;
  return key in messages ? t(key) : t("error.failed");
}

/** The codes any command may answer whatever it does: a support visit, a session that ended, a firm left, a bad form. */
const ANY_COMMAND = ["in_visit", "no_session", "no_firm", "invalid", "not_allowed", "factor_due"] as const;

/** The words of the codes a screen's acts may be refused with, the ones every command may answer included. */
export function refusals(codes: readonly string[] = []): Record<string, string> {
  return Object.fromEntries([...ANY_COMMAND, ...codes].map((code) => [code, refusal(code)]));
}
