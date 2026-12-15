// What the forms of the books' part "dinheiro" send, read on the server from the form (docs/PLANO.md F10): money as a
// person types it ("1.234,56") made cents, a percent with a comma made a dot, and the outcome of an act made the state
// the form island says. Pure.
import { centsOf } from "./money.ts";

export interface FormOutcome {
  code: string | null;
  field: string | null;
  done: boolean;
}

/** The state of a form from an act's envelope: its code and the field it names, or done. */
export function outcomeOf(
  result: { ok: true } | { ok: false; code: string; fields?: Record<string, string> },
  fieldOf: (code: string) => string | null = () => null,
): FormOutcome {
  if (result.ok) return { code: null, field: null, done: true };
  const field = result.fields ? (Object.keys(result.fields)[0]?.split(".").pop() ?? null) : fieldOf(result.code);
  return { code: result.code, field, done: false };
}

export const formText = (form: FormData, key: string): string => {
  const value = form.get(key);
  return typeof value === "string" ? value.trim() : "";
};

/** Cents as digits of a money field, "" when blank, null when it is not money. */
export function centsField(form: FormData, key: string): string | null {
  const text = formText(form, key);
  if (text === "") return "";
  const cents = centsOf(text);
  return cents === null ? null : String(cents);
}

/** A percent as the database reads it ("30.5"), "" when blank. */
export const percentField = (form: FormData, key: string): string => formText(form, key).replace(",", ".");

/** The fields of a case's fees or the firm's terms, as their forms send them; or the field that is not money. */
export function feesOfForm(form: FormData): { fees: Record<string, string> } | { field: string } {
  const fees: Record<string, string> = {};
  for (const key of [
    "entry_cents",
    "installment_cents",
    "monthly_cents",
    "success_min_cents",
    "hearing_cents",
    "appeal_cents",
  ]) {
    const cents = centsField(form, key);
    if (cents === null) return { field: key };
    fees[key] = cents;
  }
  for (const key of ["installments", "monthly_months"]) fees[key] = formText(form, key);
  for (const key of ["success_percent", "settlement_percent", "late_fine_percent", "late_interest_percent"]) {
    fees[key] = percentField(form, key);
  }
  return { fees };
}

/** A day typed as 15/12/2026 or sent by a date field (2026-12-15), as YYYY-MM-DD; null when it is no day. */
export function dayOfText(text: string): string | null {
  const plain = text.trim();
  if (/^\d{4}-\d{2}-\d{2}$/u.test(plain)) return plain;
  const br = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/u.exec(plain);
  if (!br) return null;
  return `${br[3]}-${br[2]!.padStart(2, "0")}-${br[1]!.padStart(2, "0")}`;
}
