"use server";

// The acts of the library (parity IA-051, IA-053): a source saved from the citation the lawyer types, or retired with
// why; a model saved or removed. Each goes through the library's commands, which the database checks again.
import { revalidatePath } from "next/cache";
import { removeModel, retireSource, saveModel, saveSource } from "../../../../domains/biblioteca/index.ts";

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

export interface ModelInput {
  id: string | null;
  name: string;
  document: string;
  proceedingKind: string | null;
  pieceKind: string | null;
  area: string | null;
  module: string | null;
  problem: string | null;
  body: string;
  isDefault: boolean;
  fromPlatform: string | null;
}

export type ModelOutcome = { ok: true; id: string } | { ok: false; code: string };

/** A model saved (IA-053): the command checks its marks by the rule and the database the rest. */
export async function saveModelAction(input: ModelInput): Promise<ModelOutcome> {
  const done = await saveModel(input);
  if (!done.ok) return { ok: false, code: done.code };
  revalidatePath("/biblioteca");
  return { ok: true, id: done.data.id };
}

export async function removeModelAction(id: string): Promise<{ code: string | null }> {
  const done = await removeModel({ id });
  if (!done.ok) return { code: done.code };
  revalidatePath("/biblioteca");
  return { code: null };
}
