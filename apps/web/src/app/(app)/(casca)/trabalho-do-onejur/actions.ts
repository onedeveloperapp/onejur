"use server";

// The estimates of OneJur's work saved by who decides for the firm (TR-050); the page reads them again.
import { revalidatePath } from "next/cache";
import { saveWorkEstimates } from "../../../../domains/trabalho/index.ts";

export async function saveEstimatesAction(input: {
  minutes: Record<string, number | null>;
  setCost: boolean;
  costCents: number | null;
}): Promise<{ code: string | null }> {
  const saved = await saveWorkEstimates(input);
  if (!saved.ok) return { code: saved.code };
  revalidatePath("/trabalho-do-onejur");
  return { code: null };
}
