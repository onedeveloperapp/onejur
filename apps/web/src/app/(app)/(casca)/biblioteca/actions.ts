"use server";

// The acts of the library (parity IA-051, IA-053, IA-055): a source saved from the citation the lawyer types, or
// retired with why; a model saved or removed; a document sent to become a model, its questions answered, what OneJur
// prepared saved or set aside. Each goes through the library's commands, which the database checks again.
import { revalidatePath } from "next/cache";
import {
  answerModelImport,
  dismissModelImport,
  removeModel,
  requestModelImport,
  retireSource,
  saveModel,
  saveModelImport,
  saveSource,
} from "../../../../domains/biblioteca/index.ts";
import { finishUpload, startUpload } from "../../../../domains/documentos/index.ts";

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

type Done = { ok: true } | { ok: false; code: string };

/** A document to become a model (IA-055): its upload reserved for the purpose and its address signed. */
export async function startModelSourceAction(file: {
  name: string;
  mime: string;
  bytes: number;
}): Promise<{ ok: true; fileId: string; uploadUrl: string } | { ok: false; code: string }> {
  const started = await startUpload({ purpose: "model_source", ...file });
  if (!started.ok) return { ok: false, code: started.code };
  return { ok: true, fileId: started.data.fileId, uploadUrl: started.data.uploadUrl };
}

/** The bytes arrived; OneJur is asked to make the model of them. */
export async function requestModelImportAction(input: {
  fileId: string;
  expected: string | null;
  module: string | null;
}): Promise<Done> {
  const finished = await finishUpload({ fileId: input.fileId });
  if (!finished.ok) return { ok: false, code: finished.code };
  const done = await requestModelImport(input);
  if (!done.ok) return { ok: false, code: done.code };
  revalidatePath("/biblioteca");
  return { ok: true };
}

export async function answerModelImportAction(id: string, answers: string[]): Promise<Done> {
  const done = await answerModelImport({ id, answers });
  if (!done.ok) return { ok: false, code: done.code };
  revalidatePath("/biblioteca");
  return { ok: true };
}

export async function saveModelImportAction(
  id: string,
  name: string,
  isDefault: boolean,
): Promise<{ ok: true; modelId: string } | { ok: false; code: string }> {
  const done = await saveModelImport({ id, name, isDefault });
  if (!done.ok) return { ok: false, code: done.code };
  revalidatePath("/biblioteca");
  return { ok: true, modelId: done.data.id };
}

export async function dismissModelImportAction(id: string): Promise<{ code: string | null }> {
  const done = await dismissModelImport({ id });
  if (!done.ok) return { code: done.code };
  revalidatePath("/biblioteca");
  return { code: null };
}
