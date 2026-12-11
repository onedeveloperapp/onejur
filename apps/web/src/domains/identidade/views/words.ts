// The words of the door's screens, from the identity domain's catalog, said on the server.
import { withBrand, LOCALE } from "@onejur/content";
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

/**
 * The codes any command may answer whatever it does: a support visit, where nothing is saved (parity OP-017), a
 * session that ended, a person no longer in the firm, a value the form let through. A screen's words always cover
 * them, so a refusal is never said in the general words when it has its own.
 */
const ANY_COMMAND = ["in_visit", "no_session", "no_firm", "invalid"] as const;

/** The words of the codes a screen's acts may be refused with, the ones every command may answer included. */
export function refusals(codes: readonly string[] = []): Record<string, string> {
  return Object.fromEntries([...ANY_COMMAND, ...codes].map((code) => [code, refusal(code)]));
}

/** A text for an island: the product's name in place, its other {names} kept for the island to fill. */
export function template(key: IdentidadeKey): string {
  return withBrand(messages[key]);
}

const DAY = new Intl.DateTimeFormat(LOCALE, { timeZone: "America/Sao_Paulo", dateStyle: "short" });

/** An instant as its day in Brasília: "11/12/2026". */
export function day(at: Date): string {
  return DAY.format(at);
}
