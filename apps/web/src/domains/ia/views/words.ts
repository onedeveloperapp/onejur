// The words of the AI domain's screens (what OneJur decides alone, the answers that wait), from its catalog, said on
// the server.
import { fill } from "../../../infra/catalog.ts";
import messages from "../messages.pt-BR.json" with { type: "json" };
import { LOCALE } from "@onejur/content";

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

/** The codes a reading of a document may end with, from the upload to the model, each with its words. */
const READING_CODES = [
  "type_not_allowed",
  "too_large",
  "size_invalid",
  "name_invalid",
  "storage_unavailable",
  "storage_refused",
  "upload_failed",
  "reservation_expired",
  "file_not_found",
  "file_rejected",
  "file_not_sent",
  "file_not_readable",
  "reading_unknown",
  "reading_limit",
  "reading_not_found",
  "image_too_large",
  "file_missing",
  "empty",
  "quota_reached",
  "provider_not_configured",
  "reading_held",
  "lost",
] as const;

const DOWN_DAY = new Intl.DateTimeFormat(LOCALE, { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit" });
const DOWN_TIME = new Intl.DateTimeFormat(LOCALE, {
  timeZone: "America/Sao_Paulo",
  hour: "2-digit",
  minute: "2-digit",
});

/** What a person who waits on a reading reads while the AI behind it is down (IA-008): the moment, and what to do. */
export function readingDown(since: string): string {
  const at = new Date(since);
  return t("reading.down", { day: DOWN_DAY.format(at), time: DOWN_TIME.format(at) });
}

/** The words of the island that reads a document for a form, but the two the form says (its button and its line). */
export function readingWords(): {
  sending: string;
  reading: string;
  slow: string;
  failed: string;
  errors: Record<string, string>;
} {
  return {
    sending: t("reading.sending"),
    reading: t("reading.reading"),
    slow: t("reading.slow"),
    failed: t("reading.failed"),
    errors: { ...refusals(READING_CODES), failed: t("reading.failed") },
  };
}
