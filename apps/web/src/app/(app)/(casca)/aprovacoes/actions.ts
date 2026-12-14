"use server";

// A decision of the queue (TR-047): the AI domain's command, which the database refuses unless the person's function
// decides the answer, at aal2; the queue is read again.
import { revalidatePath } from "next/cache";
import { decideApproval } from "../../../../domains/ia/index.ts";

export async function decideAction(input: {
  approval: string;
  verdict: "approved" | "rejected" | "returned";
  output: Record<string, unknown> | null;
  note: string | null;
}): Promise<{ code: string | null; outcome: string | null }> {
  const decided = await decideApproval(input);
  if (!decided.ok) return { code: decided.code, outcome: null };
  revalidatePath("/aprovacoes");
  return { code: null, outcome: decided.data.outcome };
}
