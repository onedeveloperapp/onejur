"use server";

// The client's acts on their money (FI-064): the account they receive in, always in their own CPF, and that they
// received a part. The token comes with each call and the database resolves it again; nothing of the client is kept
// here.
import { revalidatePath } from "next/cache";
import { confirmLinkShare, type FormOutcome, formText, giveLinkAccount } from "../../../../domains/financeiro/index.ts";

const ACCOUNT_FIELDS: Record<string, string> = { not_own_cpf: "pix_key", account_invalid: "account" };

export async function pixAccountAction(token: string, _previous: FormOutcome, form: FormData): Promise<FormOutcome> {
  const done = await giveLinkAccount(token, { kind: "pix", pix_key: formText(form, "pix_key") });
  if (!done.ok) return { code: done.code, field: done.code === "not_own_cpf" ? "pix_key" : null, done: false };
  revalidatePath(`/c/${token}`);
  return { code: null, field: null, done: true };
}

export async function bankAccountAction(token: string, _previous: FormOutcome, form: FormData): Promise<FormOutcome> {
  const done = await giveLinkAccount(token, {
    kind: "conta",
    bank: formText(form, "bank"),
    agency: formText(form, "agency"),
    account: formText(form, "account"),
    own: formText(form, "own") === "sim",
  });
  if (!done.ok) {
    const field = done.code === "not_own_cpf" ? "own" : (ACCOUNT_FIELDS[done.code] ?? null);
    return { code: done.code, field, done: false };
  }
  revalidatePath(`/c/${token}`);
  return { code: null, field: null, done: true };
}

export async function confirmShareAction(token: string, share: string): Promise<{ code: string | null }> {
  const done = await confirmLinkShare(token, { share });
  if (done.ok) revalidatePath(`/c/${token}`);
  return { code: done.ok ? null : done.code };
}
