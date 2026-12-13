"use server";

// The acts of the library's sources (parity IA-051): saved from the citation the lawyer types, or retired with why,
// through the library's commands, which read the citation and which the database checks again.
import { revalidatePath } from "next/cache";
import { retireSource, saveSource } from "../../../../domains/biblioteca/index.ts";

export type SaveOutcome = { ok: true; citation: string } | { ok: false; code: string };

export interface SourceInput {
  citation: string;
  title: string;
  quote: string;
  quoteBefore: string;
  sourceUrl: string;
  note: string;
  inForceFrom: string;
}

export async function saveSourceAction(input: SourceInput): Promise<SaveOutcome> {
  const done = await saveSource({ id: null, ...input, inForceFrom: input.inForceFrom || null });
  if (!done.ok) return { ok: false, code: done.code };
  revalidatePath("/biblioteca");
  return { ok: true, citation: done.data.citation };
}

export async function retireSourceAction(
  id: string,
  _value?: string,
  reason?: string,
): Promise<{ code: string | null }> {
  const done = await retireSource({ id, reason: reason ?? "" });
  if (!done.ok) return { code: done.code };
  revalidatePath("/biblioteca");
  return { code: null };
}
