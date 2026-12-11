"use server";

// The operator's acts on the jobs that died (parity OP-053): all of one kind and error at once.
import { revalidatePath } from "next/cache";
import { discardDeadJobs, retryDeadJobs } from "../../../../domains/operador/index.ts";

export async function retryDeadAction(kind: string, code: string): Promise<{ code: string | null }> {
  const done = await retryDeadJobs({ kind, code });
  if (!done.ok) return { code: done.code };
  revalidatePath("/admin/trabalhos");
  return { code: null };
}

export async function discardDeadAction(
  kind: string,
  code: string,
  _value?: string,
  reason?: string,
): Promise<{ code: string | null }> {
  const done = await discardDeadJobs({ kind, code, reason: reason ?? "" });
  if (!done.ok) return { code: done.code };
  revalidatePath("/admin/trabalhos");
  return { code: null };
}
