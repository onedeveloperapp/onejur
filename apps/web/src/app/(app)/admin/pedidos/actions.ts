"use server";

// The operator's answer to a person's request to delete their account, without deleting it (parity OP-A18).
import { revalidatePath } from "next/cache";
import { declineDeletion } from "../../../../domains/operador/index.ts";

export async function declineDeletionAction(
  request: string,
  _value?: string,
  answer?: string,
): Promise<{ code: string | null }> {
  const done = await declineDeletion({ request, answer: answer ?? "" });
  if (!done.ok) return { code: done.code };
  revalidatePath("/admin/pedidos");
  revalidatePath("/admin");
  return { code: null };
}
