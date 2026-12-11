"use server";

// The operator's acts on a module's versions (parity IA-025, IA-030, IA-031): each confirmed in its dialog, with the
// note or the reason the dialog asked for, refused by admin for anyone who is not an operator at aal2.
import { revalidatePath } from "next/cache";
import {
  discardModuleVersion,
  draftModuleVersion,
  publishModuleVersion,
  withdrawModuleVersion,
} from "../../../../domains/ia/index.ts";

function settled(result: { ok: boolean; code?: string }): { code: string | null } {
  if (!result.ok) return { code: result.code ?? "failed" };
  revalidatePath("/admin/modulos");
  return { code: null };
}

export async function draftAction(module: string, _value?: string, note?: string): Promise<{ code: string | null }> {
  return settled(await draftModuleVersion({ module, note: note ?? "" }));
}

export async function publishAction(version: string): Promise<{ code: string | null }> {
  return settled(await publishModuleVersion({ version }));
}

export async function discardAction(version: string): Promise<{ code: string | null }> {
  return settled(await discardModuleVersion({ version }));
}

export async function withdrawAction(
  version: string,
  _value?: string,
  reason?: string,
): Promise<{ code: string | null }> {
  return settled(await withdrawModuleVersion({ version, reason: reason ?? "" }));
}
