"use server";

// The operator's acts on an account with no firm (parity OP-001, OP-014, OP-015): the operator role, the block and the
// second factor, each with the note the dialog asked for, refused by admin for anyone who is not an operator at aal2,
// and the list read again.
import { revalidatePath } from "next/cache";
import { resetFactors, setBlocked, setOperator } from "../../../../domains/operador/index.ts";

function settled(result: { ok: boolean; code?: string }): { code: string | null } {
  if (!result.ok) return { code: result.code ?? "failed" };
  revalidatePath("/admin/contas");
  return { code: null };
}

export async function setOperatorAction(
  user: string,
  on: boolean,
  _value?: string,
  note?: string,
): Promise<{ code: string | null }> {
  return settled(await setOperator({ user, on, note: note ?? "" }));
}

export async function setBlockedAccountAction(
  user: string,
  blocked: boolean,
  _value?: string,
  note?: string,
): Promise<{ code: string | null }> {
  return settled(await setBlocked({ user, blocked, reason: note ?? "" }));
}

export async function resetAccountFactorsAction(
  user: string,
  _value?: string,
  note?: string,
): Promise<{ code: string | null }> {
  return settled(await resetFactors({ user, reason: note ?? "" }));
}
