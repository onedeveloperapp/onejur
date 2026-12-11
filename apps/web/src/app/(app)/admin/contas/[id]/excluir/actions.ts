"use server";

// The deletion of an account (parity OP-016): the e-mail typed again and the reason, sent to the operator's command,
// which ends the subscription at the provider first; once done, the lists and the numbers are read again.
import { revalidatePath } from "next/cache";
import { deleteAccount } from "../../../../../../domains/operador/index.ts";

export interface DeletionState {
  code: string | null;
  done: { firm: "deleted" | "kept" | "none"; files: number } | null;
}

const text = (form: FormData, name: string) => {
  const value = form.get(name);
  return typeof value === "string" ? value : "";
};

export async function deleteAccountAction(
  user: string,
  _previous: DeletionState,
  form: FormData,
): Promise<DeletionState> {
  const result = await deleteAccount({ user, email: text(form, "email"), reason: text(form, "reason") });
  if (!result.ok) return { code: result.code, done: null };
  revalidatePath("/admin");
  revalidatePath("/admin/contas");
  revalidatePath("/admin/escritorios");
  return { code: null, done: result.data };
}
