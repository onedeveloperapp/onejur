"use server";

// The night's summary asked from the Hoje (TR-002): the trabalho domain's command; the page reads again.
import { revalidatePath } from "next/cache";
import { askNightSummary } from "../../../../domains/trabalho/index.ts";

export async function askNightAction(): Promise<{ code: string | null; outcome: string | null }> {
  const asked = await askNightSummary({});
  if (!asked.ok) return { code: asked.code, outcome: null };
  revalidatePath("/inicio");
  return { code: null, outcome: asked.data.outcome };
}
