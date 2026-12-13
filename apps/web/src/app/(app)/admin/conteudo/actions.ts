"use server";

// The operator's acts on the platform's content (parity IA-054): a model saved or retired, a source saved or retired,
// through the library's commands, which check the marks and read the citation, and the database's admin functions.
import { revalidatePath } from "next/cache";
import {
  retirePlatformModel,
  retirePlatformSource,
  savePlatformModel,
  savePlatformSource,
} from "../../../../domains/biblioteca/index.ts";

export interface PlatformModelInput {
  id: string | null;
  name: string;
  document: string;
  proceedingKind: string | null;
  pieceKind: string | null;
  module: string | null;
  body: string;
  instructions: string;
  isDefault: boolean;
  provisional: boolean;
}

export async function savePlatformModelAction(
  input: PlatformModelInput,
): Promise<{ ok: true; id: string } | { ok: false; code: string }> {
  const done = await savePlatformModel(input);
  if (!done.ok) return { ok: false, code: done.code };
  revalidatePath("/admin/conteudo");
  return { ok: true, id: done.data.id };
}

export async function retirePlatformModelAction(id: string): Promise<{ code: string | null }> {
  const done = await retirePlatformModel({ id });
  if (!done.ok) return { code: done.code };
  revalidatePath("/admin/conteudo");
  return { code: null };
}

export interface PlatformSourceInput {
  citation: string;
  title: string;
  quote: string;
  quoteBefore: string;
  sourceUrl: string;
  note: string;
  inForceFrom: string | null;
  module: string | null;
}

export async function savePlatformSourceAction(
  input: PlatformSourceInput,
): Promise<{ ok: true; citation: string } | { ok: false; code: string }> {
  const done = await savePlatformSource(input);
  if (!done.ok) return { ok: false, code: done.code };
  revalidatePath("/admin/conteudo");
  return { ok: true, citation: done.data.citation };
}

export async function retirePlatformSourceAction(
  key: string,
  _value?: string,
  reason?: string,
): Promise<{ code: string | null }> {
  const done = await retirePlatformSource({ key, reason: reason ?? "" });
  if (!done.ok) return { code: done.code };
  revalidatePath("/admin/conteudo");
  return { code: null };
}
