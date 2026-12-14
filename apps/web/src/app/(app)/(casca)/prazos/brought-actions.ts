"use server";

// A deadline brought from the previous system confirmed on that system's day, with one click (parity TB-044), through
// the cases' command, which the database checks again (who looks after the deadlines, the second factor, the visit).
import { revalidatePath } from "next/cache";
import { keepPreviousDay } from "../../../../domains/casos/index.ts";

export async function keepPreviousAction(deadline: string): Promise<{ code: string | null }> {
  const answer = await keepPreviousDay({ deadline });
  if (answer.ok) revalidatePath("/prazos");
  return { code: answer.ok ? null : answer.code };
}
