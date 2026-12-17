"use server";

// The acts of the books' settings card of the clients' money and the fees (FI-041, FI-053): the firm's path for the
// money a court releases, the fee terms of a cut confirmed or taken away, and the fee terms read again from the firm's
// contract (FI-042, also from the setup's step "Assinatura"), each through the books' commands, which the database
// checks again.
import { revalidatePath } from "next/cache";
import {
  archiveFeeTerms,
  askFeeTermsReading,
  feesOfForm,
  type FormOutcome,
  formText,
  outcomeOf,
  saveFeeTerms,
  setMoneyPath,
} from "../../../../../domains/financeiro/index.ts";

const TERM_FIELDS = new Set([
  "area_id",
  "case_type",
  "module_key",
  "entry_cents",
  "installments",
  "installment_cents",
  "monthly_cents",
  "monthly_months",
  "success_percent",
  "success_min_cents",
  "settlement_percent",
  "hearing_cents",
  "appeal_cents",
  "late_fine_percent",
  "late_interest_percent",
]);

export async function moneyPathAction(value?: string): Promise<{ code: string | null }> {
  const result = await setMoneyPath({ path: value });
  if (result.ok) revalidatePath("/financeiro", "layout");
  return { code: result.ok ? null : result.code };
}

export async function feeTermsAction(_previous: FormOutcome, form: FormData): Promise<FormOutcome> {
  const read = feesOfForm(form);
  if ("field" in read) return { code: "cents", field: read.field, done: false };
  const orNull = (key: string) => formText(form, key) || null;
  const result = await saveFeeTerms({
    area_id: orNull("area_id"),
    case_type: orNull("case_type"),
    module_key: orNull("module_key"),
    fees: read.fees,
  });
  const outcome = outcomeOf(result, (code) => (TERM_FIELDS.has(code) ? code : null));
  if (outcome.done) revalidatePath("/financeiro", "layout");
  return outcome;
}

export async function archiveTermsAction(terms: string): Promise<{ code: string | null }> {
  const result = await archiveFeeTerms({ terms });
  if (result.ok) revalidatePath("/financeiro", "layout");
  return { code: result.ok ? null : result.code };
}

export async function readFeesAgainAction(): Promise<{ code: string | null }> {
  const result = await askFeeTermsReading({});
  if (result.ok) revalidatePath("/financeiro", "layout");
  return { code: result.ok ? null : result.code };
}
