// What a screen says of the fee terms read from the firm's contract (FI-042), one rule for the books' terms and the
// setup's step "Assinatura": under way; read, with the values that fill the terms (only while nobody confirmed terms for
// every case after the reading); read and found none; no fee contract; failed; or not read yet, with the way to ask.
// Nothing for who does not decide, nor for a firm with no contract. And how a value is typed in a field of the terms.
import { money } from "./money.ts";
import { t } from "./words.ts";
import type { FeeReading, FeeValues, MoneySettings } from "./dinheiro-types.ts";

export type FeeKey = keyof FeeValues;

export type ReadingShown =
  | { kind: "waiting"; text: string }
  | { kind: "read"; text: string; note: string | null; fees: FeeReading["fees"]; read: FeeKey[]; name: string }
  | { kind: "nothing" | "not_contract"; text: string; ask: string }
  | { kind: "failed" | "none"; text: string; ask: string };

/** The line's state: OneJur at work, a reading to check, a failure, or information. */
export const READING_TONE: Record<ReadingShown["kind"], "doing" | "attention" | "failed" | "info"> = {
  waiting: "doing",
  read: "attention",
  nothing: "info",
  not_contract: "info",
  failed: "failed",
  none: "info",
};

/** A value of the terms as a person types it: reais with a comma for money, a comma for a percent, blank for none. */
export function typedFee(key: string, value: number | string | null | undefined): string {
  const n = Number(value ?? 0);
  if (!n) return "";
  if (key.endsWith("_cents")) return money(n).replace(/^R\$\s*/u, "");
  return String(n).replace(".", ",");
}

/** The terms for every case in force, if any. */
export const everyCaseTerms = (settings: MoneySettings) =>
  settings.terms.find((x) => !x.area_id && !x.case_type && !x.module_key) ?? null;

export function readingShown(settings: MoneySettings | null): ReadingShown | null {
  if (!settings?.decides || !settings.contract) return null;
  const r = settings.reading;
  const name = r?.model ?? settings.contract;
  if (r?.status === "waiting") return { kind: "waiting", text: t("dinheiro.reading.waiting", { name }) };
  if (!r || !r.current) {
    return {
      kind: "none",
      text: t("dinheiro.reading.none", { name: settings.contract }),
      ask: t("dinheiro.reading.first"),
    };
  }
  if (r.status === "failed") {
    return { kind: "failed", text: t("dinheiro.reading.failed", { name }), ask: t("dinheiro.reading.again") };
  }
  const every = everyCaseTerms(settings);
  const newer = !every || !r.finished_at || Date.parse(r.finished_at) > Date.parse(every.confirmed_at);
  if (!newer) return null;
  if (r.status === "not_contract") {
    return {
      kind: "not_contract",
      text: t("dinheiro.reading.not_contract", { name }),
      ask: t("dinheiro.reading.again"),
    };
  }
  if (r.read.length === 0) {
    return { kind: "nothing", text: t("dinheiro.reading.nothing", { name }), ask: t("dinheiro.reading.again") };
  }
  return {
    kind: "read",
    text: t("dinheiro.reading.read", { name }),
    note: r.note ? t("dinheiro.reading.note", { note: r.note }) : null,
    fees: r.fees,
    read: r.read,
    name,
  };
}
