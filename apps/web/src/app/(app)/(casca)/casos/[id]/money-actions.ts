"use server";

// The acts of a case's money (FI-044, FI-048, FI-049, FI-053, FI-090), each through the books' commands, which the
// database checks again: the case's fees by hand or from the firm's terms, a split with a colleague, a cost, the path
// of the case's money, an alvará registered as received. The case is read again after an act; the live mark
// `financeiro` moves the others' screens.
import { revalidatePath } from "next/cache";
import {
  absorbCaseCost,
  centsField,
  dayOfText,
  endFeeSplit,
  feesOfForm,
  type FormOutcome,
  formText,
  outcomeOf,
  registerAlvara,
  saveCaseCost,
  saveCaseFees,
  saveFeeSplit,
  setCaseMoneyPath,
} from "../../../../../domains/financeiro/index.ts";

function settled(caseId: string, outcome: FormOutcome): FormOutcome {
  if (outcome.done) {
    revalidatePath(`/casos/${caseId}`);
    revalidatePath("/financeiro", "layout");
  }
  return outcome;
}

const FEE_FIELDS = new Set([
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
const SPLIT_FIELDS = new Set(["name", "document", "bar_registration", "percent"]);
const COST_FIELDS = new Set(["description", "cents", "spent_on", "paid_by", "owed_by"]);

export async function caseFeesAction(caseId: string, _previous: FormOutcome, form: FormData): Promise<FormOutcome> {
  const read = feesOfForm(form);
  if ("field" in read) return { code: "cents", field: read.field, done: false };
  return settled(
    caseId,
    outcomeOf(await saveCaseFees({ case: caseId, fromTerms: false, fees: read.fees }), (code) =>
      FEE_FIELDS.has(code) ? code : null,
    ),
  );
}

export async function caseFeesFromTermsAction(caseId: string, _previous: FormOutcome): Promise<FormOutcome> {
  return settled(caseId, outcomeOf(await saveCaseFees({ case: caseId, fromTerms: true })));
}

export async function feeSplitAction(caseId: string, _previous: FormOutcome, form: FormData): Promise<FormOutcome> {
  const result = await saveFeeSplit({
    case: caseId,
    name: formText(form, "name"),
    document: formText(form, "document"),
    bar_registration: formText(form, "bar_registration"),
    percent: formText(form, "percent").replace(",", "."),
  });
  return settled(
    caseId,
    outcomeOf(result, (code) => (SPLIT_FIELDS.has(code) ? code : null)),
  );
}

export async function endSplitAction(caseId: string, split: string, _value?: string, note?: string) {
  const result = await endFeeSplit({ split, reason: note ?? "" });
  if (result.ok) revalidatePath(`/casos/${caseId}`);
  return { code: result.ok ? null : result.code };
}

export async function caseCostAction(caseId: string, _previous: FormOutcome, form: FormData): Promise<FormOutcome> {
  const cents = centsField(form, "cents");
  if (!cents) return { code: "cents", field: "cents", done: false };
  const spentOn = dayOfText(formText(form, "spent_on"));
  if (!spentOn) return { code: "spent_on", field: "spent_on", done: false };
  const owed = formText(form, "owed_by");
  const result = await saveCaseCost({
    case: caseId,
    description: formText(form, "description"),
    cents: Number(cents),
    spent_on: spentOn,
    paid_by: formText(form, "paid_by"),
    owed_by: owed === "" ? null : owed,
  });
  return settled(
    caseId,
    outcomeOf(result, (code) => (COST_FIELDS.has(code) ? code : null)),
  );
}

export async function absorbCostAction(caseId: string, cost: string, _value?: string, note?: string) {
  const result = await absorbCaseCost({ cost, reason: note ?? "" });
  if (result.ok) revalidatePath(`/casos/${caseId}`);
  return { code: result.ok ? null : result.code };
}

export async function casePathAction(caseId: string, value?: string) {
  const result = await setCaseMoneyPath({ case: caseId, path: value === "firm" || value === "direct" ? value : null });
  if (result.ok) revalidatePath(`/casos/${caseId}`);
  return { code: result.ok ? null : result.code };
}

export async function alvaraAction(
  caseId: string,
  lawsuit: string,
  fact: string | null,
  _previous: FormOutcome,
  form: FormData,
): Promise<FormOutcome> {
  const cents = centsField(form, "received_cents");
  if (!cents) return { code: "received_cents", field: "received_cents", done: false };
  const on = dayOfText(formText(form, "received_on"));
  if (!on) return { code: "received_on", field: "received_on", done: false };
  const result = await registerAlvara({ lawsuit, fact, on, cents: Number(cents) });
  return settled(
    caseId,
    outcomeOf(result, (code) => (code.startsWith("received_") ? code : null)),
  );
}
