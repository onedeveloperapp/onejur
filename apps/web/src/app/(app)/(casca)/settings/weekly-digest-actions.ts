"use server";

// The person's own weekly summary turned on or off from their settings (parity TR-080).
import { revalidatePath } from "next/cache";
import { setWeeklyDigest } from "../../../../domains/gestao/index.ts";

export async function setWeeklyDigestAction(on: boolean): Promise<{ code: string | null }> {
  const done = await setWeeklyDigest({ on });
  if (!done.ok) return { code: done.code };
  revalidatePath("/settings");
  return { code: null };
}
