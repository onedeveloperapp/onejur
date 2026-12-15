"use server";

// A contact of the site marked answered or deleted with the reason (SP-030); the console reads again.
import { revalidatePath } from "next/cache";
import { deleteLead, markLeadAnswered } from "../../../../domains/site/index.ts";

export async function answeredAction(lead: string, answered: boolean): Promise<{ code: string | null }> {
  const done = await markLeadAnswered({ lead, answered });
  if (!done.ok) return { code: done.code };
  revalidatePath("/admin/leads");
  return { code: null };
}

export async function deleteLeadAction(lead: string, reason: string): Promise<{ code: string | null }> {
  const done = await deleteLead({ lead, reason });
  if (!done.ok) return { code: done.code };
  revalidatePath("/admin/leads");
  return { code: null };
}
