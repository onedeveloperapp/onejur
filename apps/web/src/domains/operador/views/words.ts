// The words of the operator's console, from its catalog, said on the server.
import { fill } from "../../../infra/catalog.ts";
import messages from "../messages.pt-BR.json" with { type: "json" };

export type OperadorKey = keyof typeof messages;

export function t(key: OperadorKey, values?: Readonly<Record<string, string | number>>): string {
  return fill(messages[key], values);
}

/** The name of a usage event, or the words the vocabulary keeps of it when the console has none yet. */
export function usageName(kind: string, description: string): string {
  const key = `usage.kind.${kind}` as OperadorKey;
  return key in messages ? t(key) : description;
}

/** The words of a refusal's code, or the general ones. */
export function refusal(code: string): string {
  const key = `error.${code}` as OperadorKey;
  return key in messages ? t(key) : t("error.failed");
}

/** The codes any act of the operator may answer: a visit going on, a session that ended, a value the form let through. */
const ANY_ACT = ["in_visit", "no_session", "not_operator", "invalid"] as const;

/** The words of the codes a console's acts may be refused with, the ones every act may answer included. */
export function refusals(codes: readonly string[] = []): Record<string, string> {
  return Object.fromEntries([...ANY_ACT, ...codes].map((code) => [code, refusal(code)]));
}
